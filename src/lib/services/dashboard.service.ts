import { dev } from '$app/environment';
import { getDashboard as getDashboardApi } from '$lib/api/dashboard.api';
import type {
	DashboardApiResponse,
	DashboardCategoryParetoMetric,
	DashboardFlowPoint,
	DashboardIndicators,
	DashboardOperationalMetrics,
	DashboardOverview,
	DashboardPeriod,
	DashboardPriorityMetric,
	DashboardQuery,
	DashboardResponse,
	DashboardServiceTimes,
	DashboardSettings,
	DashboardSlaMetrics,
	DashboardStatusMetric,
	DashboardStrategicMetrics
} from '$lib/types/dashboard';
import { ApiError, type Result } from '$lib/types/result';

const GRANULARITIES = ['day', 'week', 'month'];
const STATUS_TONES = ['error', 'success', 'info', 'warning', 'neutral'];
const PRIORITY_LABELS = ['Baixa', 'Média', 'Alta', 'Crítica', 'Não priorizada'];

export async function loadDashboard(
	query: DashboardQuery,
	fetchImpl?: typeof fetch
): Promise<Result<DashboardResponse>> {
	try {
		return { ok: true, data: toDashboardResponse(await getDashboardApi(query, fetchImpl)) };
	} catch (error) {
		if (error instanceof ApiError) {
			return {
				ok: false,
				error: {
					status: error.status,
					message:
						error.status === 400
							? error.message
							: 'Não foi possível carregar os indicadores do dashboard.'
				}
			};
		}

		return {
			ok: false,
			error: { message: 'Não foi possível conectar ao servidor.' }
		};
	}
}

function toDashboardResponse(raw: DashboardApiResponse): DashboardResponse {
	const { filters, filterOptions, summary } = raw;
	const { period, settings, overview, sla, serviceTimes, operational, strategic } = raw;

	// Campos explícitos: os legados que o backend ainda envia (`byStatus`,
	// `byPriority`, `byCategory`, `openedOverTime`) não seguem para a tela.
	return {
		filters,
		filterOptions,
		summary,
		indicators: parseDashboardIndicators({
			period,
			settings,
			overview,
			sla,
			serviceTimes,
			operational,
			strategic
		})
	};
}

// Valida os blocos do RF03. Qualquer bloco ausente ou fora do contrato torna
// os indicadores indisponíveis (`null`) em vez de exibir números incorretos.
// `sla: null` é válido: significa SLA ainda não implementado.
export function parseDashboardIndicators(raw: unknown): DashboardIndicators | null {
	if (!isRecord(raw)) return null;

	const { period, settings, overview, sla, serviceTimes, operational, strategic } = raw;
	const isValid =
		isPeriod(period) &&
		isSettings(settings) &&
		isOverview(overview) &&
		(sla === null || isSla(sla)) &&
		isServiceTimes(serviceTimes) &&
		isOperational(operational) &&
		isStrategic(strategic);

	if (!isValid) {
		if (dev) {
			console.warn('[dashboard] indicadores ausentes ou fora do contrato; exibindo indisponível.');
		}
		return null;
	}

	return { period, settings, overview, sla, serviceTimes, operational, strategic };
}

function isPeriod(value: unknown): value is DashboardPeriod {
	return (
		isRecord(value) &&
		isIsoDate(value.startAt) &&
		isIsoDate(value.endAt) &&
		isOneOf(value.granularity, GRANULARITIES)
	);
}

function isSettings(value: unknown): value is DashboardSettings {
	return (
		isRecord(value) &&
		isNullable(value.slaAlertWindowMs, isCount) &&
		isCount(value.inactivityThresholdMs)
	);
}

function isOverview(value: unknown): value is DashboardOverview {
	return (
		isRecord(value) &&
		isCount(value.created) &&
		isCount(value.completed) &&
		isNullable(value.overdue, isCount)
	);
}

function isSla(value: unknown): value is DashboardSlaMetrics {
	return (
		isRecord(value) &&
		isCount(value.completedWithSla) &&
		isCount(value.completedOnTime) &&
		isNullable(value.complianceRate, isRate) &&
		isCount(value.completedLate) &&
		isCount(value.atRisk)
	);
}

function isServiceTimes(value: unknown): value is DashboardServiceTimes {
	return (
		isRecord(value) &&
		isNullable(value.averageHandlingMs, isCount) &&
		isNullable(value.averageFirstResponseMs, isCount) &&
		isNullable(value.averageResolutionMs, isCount)
	);
}

function isOperational(value: unknown): value is DashboardOperationalMetrics {
	return (
		isRecord(value) &&
		isCount(value.backlog) &&
		isCount(value.backlogAtStart) &&
		isNullable(value.resolutionRate, isRate) &&
		isCount(value.unassigned) &&
		isCount(value.stale)
	);
}

function isStrategic(value: unknown): value is DashboardStrategicMetrics {
	return (
		isRecord(value) &&
		isArrayOf(value.inflowVsCompletion, isFlowPoint) &&
		isArrayOf(value.statusAtPeriodEnd, isStatusMetric) &&
		isArrayOf(value.priorityCreated, isPriorityMetric) &&
		isArrayOf(value.categoryPareto, isCategoryParetoMetric)
	);
}

function isFlowPoint(value: unknown): value is DashboardFlowPoint {
	return (
		isRecord(value) &&
		typeof value.period === 'string' &&
		isCount(value.created) &&
		isCount(value.completed)
	);
}

function isStatusMetric(value: unknown): value is DashboardStatusMetric {
	return (
		isRecord(value) &&
		typeof value.id === 'number' &&
		typeof value.name === 'string' &&
		isOneOf(value.tone, STATUS_TONES) &&
		typeof value.closesRequest === 'boolean' &&
		isCount(value.count)
	);
}

function isPriorityMetric(value: unknown): value is DashboardPriorityMetric {
	return (
		isRecord(value) &&
		isNullable(value.id, (id) => typeof id === 'number') &&
		isOneOf(value.label, PRIORITY_LABELS) &&
		isCount(value.count)
	);
}

function isCategoryParetoMetric(value: unknown): value is DashboardCategoryParetoMetric {
	return (
		isRecord(value) &&
		typeof value.id === 'number' &&
		typeof value.name === 'string' &&
		isCount(value.count) &&
		isRate(value.share) &&
		isRate(value.cumulativeShare)
	);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

// Contagens e durações: inteiros não negativos.
function isCount(value: unknown): value is number {
	return Number.isInteger(value) && (value as number) >= 0;
}

function isRate(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
}

// ISO 8601 UTC do contrato (`2026-11-20T14:22:45.736Z`). `Date.parse` sozinho
// aceita formatos soltos (`2026`) e datas inexistentes (`2026-02-30`): o
// formato é conferido por regex e a data, pela volta via `toISOString()`.
const ISO_UTC_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

function isIsoDate(value: unknown): value is string {
	if (typeof value !== 'string' || !ISO_UTC_PATTERN.test(value)) return false;

	const time = Date.parse(value);
	if (Number.isNaN(time)) return false;

	// Compara até os segundos — a fração de milissegundos pode ter 1 a 3 dígitos.
	return new Date(time).toISOString().slice(0, 19) === value.slice(0, 19);
}

function isOneOf(value: unknown, options: readonly string[]): boolean {
	return typeof value === 'string' && options.includes(value);
}

function isNullable(value: unknown, check: (value: unknown) => boolean): boolean {
	return value === null || check(value);
}

function isArrayOf(value: unknown, check: (item: unknown) => boolean): boolean {
	return Array.isArray(value) && value.every(check);
}
