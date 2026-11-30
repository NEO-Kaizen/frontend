import { describe, expect, it, vi } from 'vitest';

// O service só é usado pela validação; isola o client HTTP (env público).
vi.mock('$lib/api/dashboard.api', () => ({ getDashboard: vi.fn() }));

import { getDashboardMock } from '$lib/mocks/dashboard.mock';
import { parseDashboardIndicators } from '$lib/services/dashboard.service';
import { ApiError } from '$lib/types/result';
import type { DashboardIndicators } from '$lib/types/dashboard';

// O mock é a referência do contrato enquanto o backend não implementa:
// estes testes fixam a matriz de filtros e as regras de período.

function toDateParam(daysAgo: number): string {
	return new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10);
}

async function loadIndicators(query = {}): Promise<DashboardIndicators> {
	const indicators = parseDashboardIndicators(await getDashboardMock(query));
	if (!indicators) throw new Error('mock fora do contrato');
	return indicators;
}

describe('mock do dashboard', () => {
	it('respeita o contrato validado pelo service', async () => {
		await expect(loadIndicators()).resolves.toBeTruthy();
	});

	it('mantém os cards de situação atual iguais com qualquer filtro', async () => {
		const unfiltered = await getDashboardMock({});
		const filtered = await getDashboardMock({
			from: toDateParam(20),
			situation: 'open',
			categoryId: '1',
			priorityId: '4'
		});

		expect(filtered.summary).toEqual(unfiltered.summary);
	});

	it('não aplica situação e status aos indicadores de volume', async () => {
		const unfiltered = await loadIndicators();
		const filtered = await loadIndicators({ situation: 'open', statusId: '3' });

		expect(filtered.overview).toEqual(unfiltered.overview);
		expect(filtered.operational).toEqual(unfiltered.operational);
	});

	it('aplica categoria aos indicadores, mas não ao Pareto por categoria', async () => {
		const unfiltered = await loadIndicators();
		const filtered = await loadIndicators({ categoryId: '1' });

		expect(filtered.strategic.categoryPareto).toEqual(unfiltered.strategic.categoryPareto);
		expect(filtered.overview.created).toBeLessThan(unfiltered.overview.created);
	});

	it('não aplica prioridade ao gráfico por prioridade', async () => {
		const unfiltered = await loadIndicators();
		const filtered = await loadIndicators({ priorityId: '4' });

		expect(filtered.strategic.priorityCreated).toEqual(unfiltered.strategic.priorityCreated);
	});

	it('agrupa por dia em períodos curtos, incluindo dias sem movimento', async () => {
		const indicators = await loadIndicators({ from: toDateParam(9), to: toDateParam(0) });

		expect(indicators.period.granularity).toBe('day');
		expect(indicators.strategic.inflowVsCompletion).toHaveLength(10);
	});

	it('ordena o Pareto por categoria por volume, com acumulado até 100%', async () => {
		const { categoryPareto } = (await loadIndicators()).strategic;
		const counts = categoryPareto.map((category) => category.count);

		expect(counts).toEqual([...counts].sort((left, right) => right - left));
		expect(categoryPareto.at(-1)?.cumulativeShare).toBe(1);
	});

	it('mede a primeira resposta pelo registro da triagem', async () => {
		const { serviceTimes } = await loadIndicators();

		expect(serviceTimes.averageFirstResponseMs).toBeGreaterThan(0);
	});

	it('rejeita intervalo invertido com 400', async () => {
		await expect(
			getDashboardMock({ from: toDateParam(1), to: toDateParam(5) })
		).rejects.toBeInstanceOf(ApiError);
	});
});
