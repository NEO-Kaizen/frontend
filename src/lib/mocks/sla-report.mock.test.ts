import { describe, expect, it } from 'vitest';
import {
	getSlaReportCsvMock,
	getSlaReportMock,
	getSlaReportRequestsMock
} from '$lib/mocks/sla-report.mock';
import { ApiError } from '$lib/types/result';
import type { SlaReportResponse } from '$lib/types/sla-report';

// O mock precisa demonstrar as regras de filtro aprovadas por Produto, porque
// a tela e os testes e2e são construídos sobre ele antes do backend.

// O Blob do jsdom não implementa `text()`.
function readBlob(blob: Blob): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result));
		reader.onerror = () => reject(reader.error);
		reader.readAsText(blob);
	});
}

function currents(report: SlaReportResponse) {
	return [...report.stages, ...report.nonStageStatuses].map((row) => row.current);
}

function completedCounts(report: SlaReportResponse) {
	return report.stages.map((row) => row.timeStats.completedCount);
}

describe('mock do relatório de SLA', () => {
	it('o período altera o tempo por etapa, mas não o acúmulo', async () => {
		const all = await getSlaReportMock({});
		const period = await getSlaReportMock({ from: '2026-11-01', to: '2026-11-30' });

		expect(completedCounts(period)).not.toEqual(completedCounts(all));
		expect(currents(period)).toEqual(currents(all));
	});

	it('categoria e prioridade alteram tempo por etapa e acúmulo', async () => {
		const all = await getSlaReportMock({});
		const segment = await getSlaReportMock({ categoryId: '1' });

		expect(completedCounts(segment)).not.toEqual(completedCounts(all));
		expect(currents(segment)).not.toEqual(currents(all));
	});

	it('período sem solicitações zera o tempo por etapa e mantém o acúmulo', async () => {
		const all = await getSlaReportMock({});
		const empty = await getSlaReportMock({ from: '2025-01-01', to: '2025-01-31' });

		expect(empty.population.requestCount).toBe(0);
		expect(empty.stages.every((row) => row.timeStats.averageMs === null)).toBe(true);
		expect(currents(empty)).toEqual(currents(all));
	});

	it('categoria sem solicitações zera tudo', async () => {
		const empty = await getSlaReportMock({ categoryId: '5' });

		expect(currents(empty).every((current) => current.count === 0)).toBe(true);
		expect(empty.stages.every((row) => row.timeStats.completedCount === 0)).toBe(true);
	});

	it('ecoa os filtros aplicados', async () => {
		const report = await getSlaReportMock({ from: '2026-11-01', priorityId: 'unassigned' });

		expect(report.filters).toEqual({
			from: '2026-11-01',
			to: null,
			categoryId: null,
			priorityId: 'unassigned'
		});
	});

	it('responde 422 para período invertido', async () => {
		await expect(getSlaReportMock({ from: '2026-11-30', to: '2026-11-01' })).rejects.toEqual(
			new ApiError(422, 'A data inicial não pode ser posterior à data final.')
		);
	});

	it('gera o CSV com uma linha por etapa e por Status sem etapa', async () => {
		const report = await getSlaReportMock({});
		const download = await getSlaReportCsvMock({});
		const lines = (await readBlob(download.blob)).trim().split('\r\n');

		expect(download.filename).toBe('relatorio-sla-2026-12-06.csv');
		expect(lines).toHaveLength(1 + report.stages.length + report.nonStageStatuses.length);
		expect(lines[1]).toMatch(/^Etapa;Distribuição → Triagem;;38;3,0;9,0;2;5,0;7,0$/);
	});

	it('a lista completa bate com o acúmulo de cada linha e ignora o período', async () => {
		const report = await getSlaReportMock({});
		const rows = [
			...report.stages.map((row) => ({
				ref: { stageId: row.stageId, nextStageId: row.nextStageId },
				current: row.current
			})),
			...report.nonStageStatuses.map((row) => ({
				ref: { statusId: row.statusId },
				current: row.current
			}))
		];

		for (const { ref, current } of rows) {
			const page = await getSlaReportRequestsMock({
				row: ref,
				filters: { from: '2025-01-01', to: '2025-01-31' },
				page: 1,
				pageSize: 50
			});
			const ages = page.items.map((item) => item.ageMs);

			expect(page.total).toBe(current.count);
			expect(page.items.slice(0, current.oldest.length)).toEqual(current.oldest);
			expect(ages).toEqual([...ages].sort((left, right) => right - left));
		}
	});
});
