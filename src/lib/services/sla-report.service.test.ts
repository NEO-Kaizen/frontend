import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSlaReportMock } from '$lib/mocks/sla-report.mock';
import { ApiError } from '$lib/types/result';
import type { SlaReportResponse } from '$lib/types/sla-report';
import { readBlobAsText } from '$lib/utils/download';

const api = vi.hoisted(() => ({
	getSlaReport: vi.fn(),
	getSlaReportCsv: vi.fn()
}));

vi.mock('$lib/api/sla-report.api', () => api);

import { exportSlaReport, loadSlaReport } from '$lib/services/sla-report.service';

async function validReport(): Promise<SlaReportResponse> {
	return structuredClone(await getSlaReportMock({}));
}

async function expectInvalid(mutate: (report: SlaReportResponse) => void): Promise<void> {
	const report = await validReport();
	mutate(report);
	api.getSlaReport.mockResolvedValue(report);

	const result = await loadSlaReport({});

	expect(result.ok).toBe(false);
	if (!result.ok) {
		expect(result.error.message).toBe('Dados do relatório de SLA inválidos recebidos do servidor.');
	}
}

describe('relatório de SLA — carregamento', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('aceita o payload do contrato', async () => {
		const report = await validReport();
		api.getSlaReport.mockResolvedValue(report);

		const result = await loadSlaReport({ from: '2026-11-01' });

		expect(api.getSlaReport).toHaveBeenCalledWith({ from: '2026-11-01' }, undefined);
		expect(result).toEqual({ ok: true, data: report });
	});

	it('aceita etapas sem concluídas e sem acúmulo (valores null)', async () => {
		const report = await validReport();
		report.stages[0].timeStats = { completedCount: 0, averageMs: null, p90Ms: null };
		report.stages[0].current = { count: 0, averageAgeMs: null, oldest: [] };
		api.getSlaReport.mockResolvedValue(report);

		const result = await loadSlaReport({});

		expect(result.ok).toBe(true);
	});

	it('rejeita payload que não é objeto', async () => {
		api.getSlaReport.mockResolvedValue([]);

		const result = await loadSlaReport({});

		expect(result.ok).toBe(false);
	});

	it('rejeita stageId e stageKey divergentes', async () => {
		await expectInvalid((report) => {
			report.stages[2].stageKey = 'mapping';
		});
	});

	it('rejeita stageId fora do catálogo, mesmo sem stageKey', async () => {
		await expectInvalid((report) => {
			const row = report.stages[5] as unknown as Record<string, unknown>;
			row.stageId = 6;
			delete row.stageKey;
		});
	});

	it('rejeita linhas e protocolos duplicados', async () => {
		await expectInvalid((report) => {
			report.stages.push(structuredClone(report.stages[2]));
		});
		await expectInvalid((report) => {
			report.nonStageStatuses.push(structuredClone(report.nonStageStatuses[0]));
		});
		await expectInvalid((report) => {
			const row = report.stages[3].current;
			row.count = row.oldest.length + 1;
			row.oldest = [...row.oldest, structuredClone(row.oldest[0])];
		});
	});

	it('rejeita nextStageId fora da distribuição', async () => {
		await expectInvalid((report) => {
			report.stages[2].nextStageId = 3;
		});
	});

	it('rejeita distribuição sem destino', async () => {
		await expectInvalid((report) => {
			report.stages[0].nextStageId = null;
		});
	});

	it('rejeita média preenchida sem concluídas', async () => {
		await expectInvalid((report) => {
			report.stages[0].timeStats.completedCount = 0;
		});
	});

	it('rejeita duração negativa ou fracionada', async () => {
		await expectInvalid((report) => {
			report.stages[0].timeStats.averageMs = -1;
		});
		await expectInvalid((report) => {
			report.stages[0].current.averageAgeMs = 1.5;
		});
	});

	it('rejeita mais de 5 solicitações em oldest', async () => {
		await expectInvalid((report) => {
			const row = report.stages[3].current;
			row.count = 10;
			row.oldest = [...row.oldest, row.oldest[0]];
		});
	});

	it('rejeita modo de Status fora do relatório', async () => {
		await expectInvalid((report) => {
			(report.nonStageStatuses[0] as { slaMode: string }).slaMode = 'close_terminal';
		});
	});

	it('rejeita timeBasis desconhecido e sla preenchido na Fase A', async () => {
		await expectInvalid((report) => {
			(report as { timeBasis: string }).timeBasis = 'hours';
		});
		await expectInvalid((report) => {
			(report as { sla: unknown }).sla = {};
		});
	});

	it('rejeita data de entrada fora do ISO UTC', async () => {
		await expectInvalid((report) => {
			report.stages[3].current.oldest[0].enteredAt = '06/12/2026';
		});
	});

	it('traduz 401 como sessão expirada', async () => {
		api.getSlaReport.mockRejectedValue(new ApiError(401, 'cookie missing'));

		const result = await loadSlaReport({});

		expect(result).toEqual({
			ok: false,
			error: { status: 401, message: 'Sua sessão expirou. Entre novamente para continuar.' }
		});
	});

	it('traduz 403 sem expor a mensagem do backend', async () => {
		api.getSlaReport.mockRejectedValue(new ApiError(403, 'reports:read ausente'));

		const result = await loadSlaReport({});

		expect(result.ok).toBe(false);
		if (!result.ok) {
			expect(result.error.status).toBe(403);
			expect(result.error.message).not.toContain('reports:read');
		}
	});

	it('repassa a mensagem de validação do 422', async () => {
		api.getSlaReport.mockRejectedValue(
			new ApiError(422, 'A data inicial não pode ser posterior à data final.')
		);

		const result = await loadSlaReport({ from: '2026-12-01', to: '2026-11-01' });

		expect(result).toEqual({
			ok: false,
			error: { status: 422, message: 'A data inicial não pode ser posterior à data final.' }
		});
	});

	it('no 422 usa a mensagem por campo, sem o prefixo técnico', async () => {
		api.getSlaReport.mockRejectedValue(
			new ApiError(
				422,
				'Campos inválidos: from — A data inicial não pode ser posterior à data final.',
				undefined,
				{ from: 'A data inicial não pode ser posterior à data final.' }
			)
		);

		const result = await loadSlaReport({ from: '2026-11-30', to: '2026-11-01' });

		expect(result).toEqual({
			ok: false,
			error: { status: 422, message: 'A data inicial não pode ser posterior à data final.' }
		});
	});

	it('sem mensagens por campo, tira o prefixo e o nome técnico de cada campo', async () => {
		api.getSlaReport.mockRejectedValue(
			new ApiError(
				422,
				'Campos inválidos: from — Data inválida.; to — A data final não pode estar no futuro.'
			)
		);

		const result = await loadSlaReport({ from: 'x', to: '2030-01-01' });

		expect(result).toEqual({
			ok: false,
			error: {
				status: 422,
				message: 'Data inválida. A data final não pode estar no futuro.'
			}
		});
	});

	it('trata 400 de validação como o 422', async () => {
		api.getSlaReport.mockRejectedValue(new ApiError(400, 'Data inicial inválida.'));

		const result = await loadSlaReport({ from: '2026-13-01' });

		expect(result).toEqual({
			ok: false,
			error: { status: 400, message: 'Data inicial inválida.' }
		});
	});

	it('usa mensagem genérica para 500 e falha de conexão', async () => {
		api.getSlaReport.mockRejectedValueOnce(new ApiError(500, 'stack trace'));
		api.getSlaReport.mockRejectedValueOnce(new TypeError('fetch failed'));

		const serverError = await loadSlaReport({});
		const connectionError = await loadSlaReport({});

		expect(serverError).toEqual({
			ok: false,
			error: { status: 500, message: 'Não foi possível carregar o relatório de SLA.' }
		});
		expect(connectionError).toEqual({
			ok: false,
			error: { message: 'Não foi possível conectar ao servidor.' }
		});
	});
});

describe('relatório de SLA — exportação', () => {
	// CSV no formato do backend: BOM, `;`, tudo entre aspas, vírgula decimal e
	// `'` antes de texto que começaria uma fórmula.
	const CSV =
		'\uFEFF"Tipo";"Etapa / Status";"Concluídas";"Tempo médio (h)"\r\n' +
		'"Etapa";"Triagem";"3";"12,5"\r\n' +
		'"Status sem etapa";"\'=Pausada";"0";""\r\n';
	const csvDownload = () => ({
		blob: new Blob([CSV], { type: 'text/csv' }),
		filename: 'relatorio-sla-2026-12-06.csv'
	});

	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('devolve o CSV do backend', async () => {
		const download = csvDownload();
		api.getSlaReportCsv.mockResolvedValue(download);

		const result = await exportSlaReport({ categoryId: '1' }, 'csv');

		expect(api.getSlaReportCsv).toHaveBeenCalledWith({ categoryId: '1' });
		expect(result).toEqual({ ok: true, data: download });
	});

	it('gera o XLSX a partir do mesmo CSV, com números como números', async () => {
		api.getSlaReportCsv.mockResolvedValue(csvDownload());

		const result = await exportSlaReport({}, 'xlsx');

		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.data.filename).toBe('relatorio-sla-2026-12-06.xlsx');
		expect(result.data.blob.type).toBe(
			'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
		);

		// ZIP sem compressão: o XML da aba aparece legível dentro do arquivo.
		const content = await readBlobAsText(result.data.blob);
		expect(content).toContain('<c r="C2"><v>3</v></c>');
		expect(content).toContain('<c r="D2"><v>12.5</v></c>');
		expect(content).toContain('<t xml:space="preserve">Triagem</t>');
		expect(content).toContain('<t xml:space="preserve">=Pausada</t>');
		expect(content).not.toContain('<c r="D3"');
		expect(content).not.toContain('\uFEFF');
	});

	it('traduz erros da exportação', async () => {
		api.getSlaReportCsv.mockRejectedValueOnce(new ApiError(500, 'boom'));
		api.getSlaReportCsv.mockRejectedValueOnce(new ApiError(403, 'forbidden'));

		const serverError = await exportSlaReport({}, 'xlsx');
		const forbidden = await exportSlaReport({}, 'csv');

		expect(serverError.ok).toBe(false);
		if (!serverError.ok) {
			expect(serverError.error.message).toBe('Não foi possível exportar o relatório de SLA.');
		}
		expect(forbidden.ok).toBe(false);
		if (!forbidden.ok) {
			expect(forbidden.error.message).toBe(
				'Seu perfil não possui permissão para acessar o relatório de SLA.'
			);
		}
	});
});
