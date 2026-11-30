import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '$lib/types/result';
import type { DashboardApiResponse, DashboardIndicators } from '$lib/types/dashboard';

const api = vi.hoisted(() => ({ getDashboard: vi.fn() }));

vi.mock('$lib/api/dashboard.api', () => api);

import { loadDashboard, parseDashboardIndicators } from '$lib/services/dashboard.service';

const indicators: DashboardIndicators = {
	period: {
		startAt: '2026-10-01T00:00:00.000Z',
		endAt: '2026-10-31T23:59:59.999Z',
		granularity: 'day'
	},
	settings: { slaAlertWindowMs: 86_400_000, inactivityThresholdMs: 432_000_000 },
	overview: { created: 38, completed: 31, overdue: 6 },
	sla: {
		completedWithSla: 28,
		completedOnTime: 23,
		complianceRate: 0.8214,
		completedLate: 5,
		atRisk: 4
	},
	serviceTimes: {
		averageHandlingMs: 183_600_000,
		averageFirstResponseMs: null,
		averageResolutionMs: 262_800_000
	},
	operational: { backlog: 40, backlogAtStart: 33, resolutionRate: 0.4366, unassigned: 7, stale: 3 },
	strategic: {
		inflowVsCompletion: [{ period: '2026-10-01', created: 2, completed: 1 }],
		statusAtPeriodEnd: [
			{ id: 3, name: 'Em triagem', tone: 'info', closesRequest: false, count: 12 }
		],
		priorityCreated: [{ id: null, label: 'Não priorizada', count: 9 }],
		categoryPareto: [{ id: 1, name: 'Automação', count: 13, share: 1, cumulativeShare: 1 }]
	}
};

const currentFields: Omit<DashboardApiResponse, keyof DashboardIndicators> = {
	filters: {
		from: null,
		to: null,
		situation: null,
		statusId: null,
		categoryId: null,
		priorityId: null
	},
	filterOptions: { statuses: [], categories: [], priorities: [] },
	summary: { total: 10, open: 4, closed: 6, overdue: null, unassigned: 1 },
	byStatus: [],
	byPriority: [],
	byCategory: [],
	openedOverTime: []
};

describe('parseDashboardIndicators', () => {
	it('aceita os blocos do contrato, inclusive médias sem denominador (null)', () => {
		expect(parseDashboardIndicators(indicators)).toEqual(indicators);
	});

	it('aceita sla null (SLA ainda não implementado)', () => {
		const withoutSla = {
			...indicators,
			sla: null,
			overview: { ...indicators.overview, overdue: null }
		};

		expect(parseDashboardIndicators(withoutSla)?.sla).toBeNull();
		expect(parseDashboardIndicators(withoutSla)?.serviceTimes).toEqual(indicators.serviceTimes);
	});

	it('torna os indicadores indisponíveis quando um bloco está ausente', () => {
		const withoutOperational: Record<string, unknown> = { ...indicators };
		delete withoutOperational.operational;

		expect(parseDashboardIndicators(withoutOperational)).toBeNull();
	});

	it.each([
		['taxa acima de 1', { operational: { ...indicators.operational, resolutionRate: 1.2 } }],
		['contagem negativa', { overview: { ...indicators.overview, created: -1 } }],
		['granularidade desconhecida', { period: { ...indicators.period, granularity: 'year' } }],
		['data inválida', { period: { ...indicators.period, endAt: 'ontem' } }],
		['data fora do formato ISO', { period: { ...indicators.period, endAt: '2026' } }],
		['data inexistente', { period: { ...indicators.period, endAt: '2026-02-30T00:00:00.000Z' } }],
		[
			'item de gráfico fora do contrato',
			{ strategic: { ...indicators.strategic, categoryPareto: [{ id: null, name: 'Automação' }] } }
		]
	])('rejeita %s', (_case, override) => {
		expect(parseDashboardIndicators({ ...indicators, ...override })).toBeNull();
	});
});

describe('loadDashboard', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.spyOn(console, 'warn').mockImplementation(() => {});
	});

	it('mantém os campos atuais e expõe os blocos validados em indicators', async () => {
		api.getDashboard.mockResolvedValue({ ...currentFields, ...indicators });

		const result = await loadDashboard({});

		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.data.summary).toEqual(currentFields.summary);
		expect(result.data.indicators).toEqual(indicators);
		expect(result.data).not.toHaveProperty('overview');
	});

	it('segue sem indicadores enquanto o backend não envia os blocos novos', async () => {
		api.getDashboard.mockResolvedValue(currentFields);

		const result = await loadDashboard({});

		expect(result.ok).toBe(true);
		if (result.ok) expect(result.data.indicators).toBeNull();
	});

	it('repassa a mensagem do backend em erro 400 (período inválido)', async () => {
		api.getDashboard.mockRejectedValue(
			new ApiError(400, 'A data inicial deve ser anterior ou igual à data final.')
		);

		const result = await loadDashboard({ from: '2026-10-31', to: '2026-10-01' });

		expect(result).toEqual({
			ok: false,
			error: { status: 400, message: 'A data inicial deve ser anterior ou igual à data final.' }
		});
	});
});
