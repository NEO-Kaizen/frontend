import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSlaReportMock } from '$lib/mocks/sla-report.mock';
import { ApiError } from '$lib/types/result';
import type { SlaReportResponse } from '$lib/types/sla-report';

const api = vi.hoisted(() => ({
	getSlaReport: vi.fn(),
	getSlaReportCsv: vi.fn()
}));

vi.mock('$lib/api/sla-report.api', () => api);

import { exportSlaReportCsv, loadSlaReport } from '$lib/services/sla-report.service';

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

describe('relatório de SLA — exportação CSV', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('devolve o arquivo baixado', async () => {
		const download = { blob: new Blob(['a;b']), filename: 'relatorio-sla-2026-12-06.csv' };
		api.getSlaReportCsv.mockResolvedValue(download);

		const result = await exportSlaReportCsv({ categoryId: '1' });

		expect(api.getSlaReportCsv).toHaveBeenCalledWith({ categoryId: '1' });
		expect(result).toEqual({ ok: true, data: download });
	});

	it('traduz erros da exportação', async () => {
		api.getSlaReportCsv.mockRejectedValueOnce(new ApiError(500, 'boom'));
		api.getSlaReportCsv.mockRejectedValueOnce(new ApiError(403, 'forbidden'));

		const serverError = await exportSlaReportCsv({});
		const forbidden = await exportSlaReportCsv({});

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
