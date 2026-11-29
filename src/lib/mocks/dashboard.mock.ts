import type {
	DashboardApiResponse,
	DashboardCategoryMetric,
	DashboardCauseMetric,
	DashboardFlowPoint,
	DashboardGranularity,
	DashboardOperationalMetrics,
	DashboardOverview,
	DashboardPriorityMetric,
	DashboardQuery,
	DashboardSlaMetrics,
	DashboardStatusMetric
} from '$lib/types/dashboard';
import { ApiError } from '$lib/types/result';

// Mock do contrato dashboard-indicators (frontend-first). Os dados são
// fictícios e gerados de forma determinística a partir de uma semente; os
// indicadores são calculados como o backend deve calcular.

// Alterna entre "SLA implementado" e "SLA não configurado" (P9).
const MOCK_SLA_ENABLED = true;
const MOCK_REQUEST_COUNT = 160;
const MOCK_HISTORY_DAYS = 210;
const MOCK_SEED = 20261129;

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const SLA_ALERT_WINDOW_MS = 2 * DAY_MS;
const INACTIVITY_THRESHOLD_MS = 5 * DAY_MS;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

type MockStatus = Omit<DashboardStatusMetric, 'count'>;
type PriorityLabel = DashboardPriorityMetric['label'];

// Na ordem do fluxo (equivalente a `statuses.order_number`).
const statuses = {
	received: { id: 1, name: 'Solicitação enviada', tone: 'info', closesRequest: false },
	triage: { id: 3, name: 'Em triagem', tone: 'info', closesRequest: false },
	mapping: { id: 7, name: 'Em mapeamento', tone: 'info', closesRequest: false },
	development: { id: 14, name: 'Em desenvolvimento', tone: 'info', closesRequest: false },
	done: { id: 16, name: 'Concluído', tone: 'success', closesRequest: true },
	cancelled: { id: 17, name: 'Cancelado', tone: 'neutral', closesRequest: true }
} as const satisfies Record<string, MockStatus>;

const STATUS_ORDER: MockStatus[] = Object.values(statuses);
const FLOW: MockStatus[] = [statuses.triage, statuses.mapping, statuses.development, statuses.done];

const categories = [
	{ id: 1, name: 'Automação' },
	{ id: 2, name: 'Melhoria de processo' },
	{ id: 4, name: 'Dashboard ou relatório' },
	{ id: 5, name: 'Análise de dados' }
] as const satisfies ReadonlyArray<Omit<DashboardCategoryMetric, 'count'>>;

const causes = [
	{ id: 1, name: 'Processo manual' },
	{ id: 2, name: 'Retrabalho' },
	{ id: 3, name: 'Falta de integração' },
	{ id: 4, name: 'Erro de dados' },
	{ id: 5, name: 'Exigência regulatória' }
] as const;

const NO_CAUSE_NAME = 'Sem causa informada';

const priorities = [
	{ id: 1, label: 'Baixa' },
	{ id: 2, label: 'Média' },
	{ id: 3, label: 'Alta' },
	{ id: 4, label: 'Crítica' }
] as const;

const PRIORITY_LABELS: PriorityLabel[] = ['Crítica', 'Alta', 'Média', 'Baixa', 'Não priorizada'];

const priorityIdByLabel: Record<PriorityLabel, number | null> = {
	Baixa: 1,
	Média: 2,
	Alta: 3,
	Crítica: 4,
	'Não priorizada': null
};

// Prazo de SLA por prioridade; solicitações não priorizadas não têm SLA aplicável.
const SLA_BY_PRIORITY: Record<PriorityLabel, number | null> = {
	Crítica: 7 * DAY_MS,
	Alta: 15 * DAY_MS,
	Média: 25 * DAY_MS,
	Baixa: 40 * DAY_MS,
	'Não priorizada': null
};

// Matriz de filtros do contrato: quais filtros (além do período) restringem
// cada área. Os cards de situação atual não recebem filtro algum.
type MockFilterKey = 'situation' | 'status' | 'category' | 'priority';

const FILTERS_BY_AREA = {
	indicators: ['category', 'priority'],
	priorityChart: ['situation', 'status', 'category'],
	categoryChart: ['situation', 'status', 'priority'],
	causesChart: ['situation', 'status', 'category', 'priority'],
	legacyCharts: ['situation', 'status', 'category', 'priority']
} as const satisfies Record<string, readonly MockFilterKey[]>;

interface MockStatusEntry {
	status: MockStatus;
	at: number;
}

interface MockDashboardRequest {
	createdAt: number;
	categoryId: number;
	priority: PriorityLabel;
	causeId: number | null;
	// Transições em ordem cronológica; a primeira é a criação.
	statusHistory: MockStatusEntry[];
	firstAssignedAt: number | null;
	firstResponseAt: number | null;
	dueAt: number | null;
	// Instantes de qualquer atualização registrada (status, atribuição, notas).
	activityAt: number[];
}

interface MockPeriod {
	startAt: number;
	endAt: number;
}

const requests = createMockRequests(Date.now());

export async function getDashboardMock(query: DashboardQuery): Promise<DashboardApiResponse> {
	const now = Date.now();
	const period = resolvePeriod(query, now);
	const granularity = resolveGranularity(period);
	const pick = (area: keyof typeof FILTERS_BY_AREA) =>
		requests.filter((request) => matchesFilters(request, query, FILTERS_BY_AREA[area], now));

	const indicatorRequests = pick('indicators');
	const legacyRequests = pick('legacyCharts').filter((request) =>
		isInPeriod(request.createdAt, period)
	);

	return {
		filters: {
			from: query.from ?? null,
			to: query.to ?? null,
			situation: query.situation ?? null,
			statusId: query.statusId ? Number(query.statusId) : null,
			categoryId: query.categoryId ? Number(query.categoryId) : null,
			priorityId:
				query.priorityId === 'unassigned'
					? 'unassigned'
					: query.priorityId
						? Number(query.priorityId)
						: null
		},
		filterOptions: {
			statuses: STATUS_ORDER.map(({ id, name }) => ({ id, name })),
			categories: [...categories],
			priorities: [...priorities]
		},
		summary: buildSummary(now),
		byStatus: countByStatus(legacyRequests, now),
		byPriority: countByPriority(legacyRequests),
		byCategory: countByCategory(
			pick('categoryChart').filter((request) => isInPeriod(request.createdAt, period))
		),
		openedOverTime: countOpenedByMonth(legacyRequests),
		period: {
			startAt: new Date(period.startAt).toISOString(),
			endAt: new Date(period.endAt).toISOString(),
			granularity
		},
		settings: {
			slaAlertWindowMs: MOCK_SLA_ENABLED ? SLA_ALERT_WINDOW_MS : null,
			inactivityThresholdMs: INACTIVITY_THRESHOLD_MS
		},
		overview: buildOverview(indicatorRequests, period),
		sla: MOCK_SLA_ENABLED ? buildSla(indicatorRequests, period) : null,
		operational: buildOperational(indicatorRequests, period),
		strategic: {
			inflowVsCompletion: buildInflowVsCompletion(indicatorRequests, period, granularity),
			statusAtPeriodEnd: countByStatus(
				indicatorRequests.filter((request) => request.createdAt <= period.endAt),
				period.endAt
			),
			priorityCreated: countByPriority(
				pick('priorityChart').filter((request) => isInPeriod(request.createdAt, period))
			),
			causesPareto: buildCausesPareto(
				pick('causesChart').filter((request) => isInPeriod(request.createdAt, period))
			)
		}
	};
}

// --- Período --------------------------------------------------------------

function resolvePeriod(query: DashboardQuery, now: number): MockPeriod {
	const from = query.from
		? parseDate(query.from, 'T00:00:00.000Z', 'Data inicial inválida.')
		: null;
	const to = query.to ? parseDate(query.to, 'T23:59:59.999Z', 'Data final inválida.') : null;

	if (from !== null && from > now) {
		throw new ApiError(400, 'A data inicial não pode estar no futuro.');
	}

	const startAt = from ?? Math.min(...requests.map((request) => request.createdAt));
	const endAt = to === null ? now : Math.min(to, now);

	if (startAt > endAt) {
		throw new ApiError(400, 'A data inicial deve ser anterior ou igual à data final.');
	}

	return { startAt, endAt };
}

function parseDate(value: string, time: string, message: string): number {
	const parsed = DATE_PATTERN.test(value) ? Date.parse(`${value}${time}`) : Number.NaN;
	if (Number.isNaN(parsed)) throw new ApiError(400, message);
	return parsed;
}

function resolveGranularity({ startAt, endAt }: MockPeriod): DashboardGranularity {
	const span = endAt - startAt;
	if (span <= 31 * DAY_MS) return 'day';
	if (span <= 180 * DAY_MS) return 'week';
	return 'month';
}

function isInPeriod(instant: number | null, { startAt, endAt }: MockPeriod): boolean {
	return instant !== null && instant >= startAt && instant <= endAt;
}

// --- Estado de uma solicitação em um instante ------------------------------

function getStatusAt(request: MockDashboardRequest, instant: number): MockStatusEntry | null {
	let current: MockStatusEntry | null = null;
	for (const entry of request.statusHistory) {
		if (entry.at > instant) break;
		current = entry;
	}
	return current;
}

// Concluída = status de conclusão (cancelamento não conta, P1). A data é a da
// última entrada no status, então uma reabertura desfaz a conclusão.
function getCompletedAt(request: MockDashboardRequest, instant: number): number | null {
	const entry = getStatusAt(request, instant);
	return entry?.status.id === statuses.done.id ? entry.at : null;
}

// Existente e ainda não encerrada (nem concluída nem cancelada) no instante.
function isPendingAt(request: MockDashboardRequest, instant: number): boolean {
	const entry = getStatusAt(request, instant);
	return entry !== null && !entry.status.closesRequest;
}

function isAssignedAt(request: MockDashboardRequest, instant: number): boolean {
	return request.firstAssignedAt !== null && request.firstAssignedAt <= instant;
}

function getLastActivityAt(request: MockDashboardRequest, instant: number): number {
	return Math.max(...request.activityAt.filter((at) => at <= instant));
}

function isOverdueAt(request: MockDashboardRequest, instant: number): boolean {
	return isPendingAt(request, instant) && request.dueAt !== null && request.dueAt <= instant;
}

// --- Filtros ----------------------------------------------------------------

// Situação e status são avaliados pelo estado atual da solicitação.
function matchesFilters(
	request: MockDashboardRequest,
	query: DashboardQuery,
	keys: readonly MockFilterKey[],
	now: number
): boolean {
	return keys.every((key) => {
		if (key === 'situation') return matchesSituation(request, query.situation, now);
		if (key === 'status') {
			return !query.statusId || String(getStatusAt(request, now)?.status.id) === query.statusId;
		}
		if (key === 'category') {
			return !query.categoryId || String(request.categoryId) === query.categoryId;
		}
		if (!query.priorityId) return true;
		return query.priorityId === 'unassigned'
			? priorityIdByLabel[request.priority] === null
			: String(priorityIdByLabel[request.priority]) === query.priorityId;
	});
}

function matchesSituation(
	request: MockDashboardRequest,
	situation: DashboardQuery['situation'],
	now: number
): boolean {
	if (!situation) return true;
	if (situation === 'open') return isPendingAt(request, now);
	if (situation === 'closed') return !isPendingAt(request, now);
	if (situation === 'overdue') return MOCK_SLA_ENABLED && isOverdueAt(request, now);
	return isPendingAt(request, now) && !isAssignedAt(request, now);
}

// --- Cálculo dos blocos -----------------------------------------------------

function buildSummary(now: number): DashboardApiResponse['summary'] {
	const open = requests.filter((request) => isPendingAt(request, now));

	return {
		total: requests.length,
		open: open.length,
		closed: requests.length - open.length,
		overdue: MOCK_SLA_ENABLED
			? requests.filter((request) => isOverdueAt(request, now)).length
			: null,
		unassigned: open.filter((request) => !isAssignedAt(request, now)).length
	};
}

function buildOverview(items: MockDashboardRequest[], period: MockPeriod): DashboardOverview {
	return {
		created: items.filter((request) => isInPeriod(request.createdAt, period)).length,
		completed: items.filter((request) => isInPeriod(getCompletedAt(request, period.endAt), period))
			.length,
		overdue: MOCK_SLA_ENABLED
			? items.filter((request) => isOverdueAt(request, period.endAt)).length
			: null
	};
}

function buildSla(items: MockDashboardRequest[], period: MockPeriod): DashboardSlaMetrics {
	const completed = items.flatMap((request) => {
		const completedAt = getCompletedAt(request, period.endAt);
		return isInPeriod(completedAt, period) ? [{ request, completedAt: completedAt as number }] : [];
	});
	const withSla = completed.filter(({ request }) => request.dueAt !== null);
	const onTime = withSla.filter(({ request, completedAt }) => completedAt <= (request.dueAt ?? 0));
	const alertLimit = period.endAt + SLA_ALERT_WINDOW_MS;

	return {
		completedWithSla: withSla.length,
		completedOnTime: onTime.length,
		complianceRate: toRate(onTime.length, withSla.length),
		completedLate: withSla.length - onTime.length,
		atRisk: items.filter(
			(request) =>
				isPendingAt(request, period.endAt) &&
				request.dueAt !== null &&
				request.dueAt > period.endAt &&
				request.dueAt <= alertLimit
		).length,
		averageHandlingMs: toAverage(
			completed
				.filter(({ request }) => request.firstAssignedAt !== null)
				.map(({ request, completedAt }) => completedAt - (request.firstAssignedAt ?? 0))
		),
		averageFirstResponseMs: toAverage(
			items
				.filter((request) => isInPeriod(request.firstResponseAt, period))
				.map((request) => (request.firstResponseAt ?? 0) - request.createdAt)
		),
		averageResolutionMs: toAverage(
			completed.map(({ request, completedAt }) => completedAt - request.createdAt)
		)
	};
}

function buildOperational(
	items: MockDashboardRequest[],
	period: MockPeriod
): DashboardOperationalMetrics {
	const pending = items.filter((request) => isPendingAt(request, period.endAt));
	const backlogAtStart = items.filter(
		(request) => request.createdAt < period.startAt && isPendingAt(request, period.startAt)
	).length;
	const { created, completed } = buildOverview(items, period);
	const staleLimit = period.endAt - INACTIVITY_THRESHOLD_MS;

	return {
		backlog: pending.length,
		backlogAtStart,
		resolutionRate: toRate(completed, backlogAtStart + created),
		unassigned: pending.filter((request) => !isAssignedAt(request, period.endAt)).length,
		stale: pending.filter((request) => getLastActivityAt(request, period.endAt) < staleLimit).length
	};
}

function buildInflowVsCompletion(
	items: MockDashboardRequest[],
	period: MockPeriod,
	granularity: DashboardGranularity
): DashboardFlowPoint[] {
	const points = new Map<string, DashboardFlowPoint>(
		listBuckets(period, granularity).map((key) => [key, { period: key, created: 0, completed: 0 }])
	);

	for (const request of items) {
		if (isInPeriod(request.createdAt, period)) {
			const point = points.get(toBucketKey(request.createdAt, granularity));
			if (point) point.created += 1;
		}

		const completedAt = getCompletedAt(request, period.endAt);
		if (completedAt !== null && isInPeriod(completedAt, period)) {
			const point = points.get(toBucketKey(completedAt, granularity));
			if (point) point.completed += 1;
		}
	}

	return [...points.values()];
}

function buildCausesPareto(items: MockDashboardRequest[]): DashboardCauseMetric[] {
	const counts = new Map<number | null, number>();
	for (const request of items) increment(counts, request.causeId);

	const ranked = [...counts.entries()]
		.map(([id, count]) => ({
			id,
			name: causes.find((cause) => cause.id === id)?.name ?? NO_CAUSE_NAME,
			count
		}))
		.sort(
			(left, right) =>
				Number(left.id === null) - Number(right.id === null) ||
				right.count - left.count ||
				left.name.localeCompare(right.name)
		);

	let accumulated = 0;
	return ranked.map((cause) => {
		accumulated += cause.count;
		return {
			...cause,
			share: roundRate(cause.count / items.length),
			cumulativeShare: roundRate(accumulated / items.length)
		};
	});
}

function countByStatus(items: MockDashboardRequest[], instant: number): DashboardStatusMetric[] {
	const counts = new Map<number, number>();
	for (const request of items) {
		const entry = getStatusAt(request, instant);
		if (entry) increment(counts, entry.status.id);
	}

	return STATUS_ORDER.filter((status) => counts.has(status.id)).map((status) => ({
		...status,
		count: counts.get(status.id) ?? 0
	}));
}

function countByPriority(items: MockDashboardRequest[]): DashboardPriorityMetric[] {
	const counts = new Map<PriorityLabel, number>();
	for (const request of items) increment(counts, request.priority);

	return PRIORITY_LABELS.filter((label) => counts.has(label)).map((label) => ({
		id: priorityIdByLabel[label],
		label,
		count: counts.get(label) ?? 0
	}));
}

function countByCategory(items: MockDashboardRequest[]): DashboardCategoryMetric[] {
	const counts = new Map<number, number>();
	for (const request of items) increment(counts, request.categoryId);

	return categories
		.filter((category) => counts.has(category.id))
		.map((category) => ({ ...category, count: counts.get(category.id) ?? 0 }));
}

function countOpenedByMonth(items: MockDashboardRequest[]): DashboardApiResponse['openedOverTime'] {
	const counts = new Map<string, number>();
	for (const request of items) increment(counts, toBucketKey(request.createdAt, 'month'));

	return [...counts.entries()]
		.sort(([left], [right]) => left.localeCompare(right))
		.map(([period, count]) => ({ period, count }));
}

// --- Agrupamento temporal (UTC) ---------------------------------------------

function toBucketKey(instant: number, granularity: DashboardGranularity): string {
	const iso = new Date(getBucketStart(instant, granularity)).toISOString();
	return granularity === 'month' ? iso.slice(0, 7) : iso.slice(0, 10);
}

// Início do dia, da semana ISO (segunda-feira) ou do mês, em UTC.
function getBucketStart(instant: number, granularity: DashboardGranularity): number {
	const date = new Date(instant);
	const year = date.getUTCFullYear();
	const month = date.getUTCMonth();
	const day = date.getUTCDate();

	if (granularity === 'month') return Date.UTC(year, month, 1);
	if (granularity === 'week') return Date.UTC(year, month, day - ((date.getUTCDay() + 6) % 7));
	return Date.UTC(year, month, day);
}

function listBuckets(period: MockPeriod, granularity: DashboardGranularity): string[] {
	const keys: string[] = [];
	let cursor = getBucketStart(period.startAt, granularity);

	while (cursor <= period.endAt) {
		keys.push(toBucketKey(cursor, granularity));
		const date = new Date(cursor);
		cursor =
			granularity === 'month'
				? Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)
				: cursor + (granularity === 'week' ? 7 : 1) * DAY_MS;
	}

	return keys;
}

// --- Utilitários numéricos ---------------------------------------------------

function toRate(numerator: number, denominator: number): number | null {
	return denominator === 0 ? null : roundRate(Math.min(numerator / denominator, 1));
}

function roundRate(value: number): number {
	return Math.round(value * 10_000) / 10_000;
}

function toAverage(values: number[]): number | null {
	if (values.length === 0) return null;
	return Math.round(values.reduce((total, value) => total + value, 0) / values.length);
}

function increment<TKey>(map: Map<TKey, number>, key: TKey): void {
	map.set(key, (map.get(key) ?? 0) + 1);
}

// --- Geração dos dados fictícios ---------------------------------------------

function createMockRequests(now: number): MockDashboardRequest[] {
	const random = createRandom(MOCK_SEED);
	return Array.from({ length: MOCK_REQUEST_COUNT }, () => createMockRequest(random, now));
}

function createMockRequest(random: () => number, now: number): MockDashboardRequest {
	const createdAt = roundToMinute(now - random() * MOCK_HISTORY_DAYS * DAY_MS);
	const priority = pickOne(random, PRIORITY_LABELS);
	const statusHistory = createStatusHistory(random, createdAt, now);
	const triage = statusHistory.find((entry) => entry.status.id === statuses.triage.id);
	const movedPastTriage = statusHistory.length > 2;
	const firstAssignedAt =
		triage && (movedPastTriage || random() > 0.35)
			? triage.at + roundToMinute(random() * HOUR_MS * 6)
			: null;
	const firstResponseAt = triage ? triage.at + roundToMinute(random() * DAY_MS * 0.5) : null;
	const slaDuration = SLA_BY_PRIORITY[priority];

	const activityAt = [
		...statusHistory.map((entry) => entry.at),
		firstAssignedAt,
		firstResponseAt
	].filter((at): at is number => at !== null && at <= now);
	// Notas e edições após a última transição: algumas solicitações seguem
	// sendo atualizadas, outras ficam paradas (indicador "sem atualização").
	const lastTransition = Math.max(...activityAt);
	const extraUpdates = Math.floor(random() * 3);
	for (let index = 0; index < extraUpdates; index += 1) {
		const updatedAt = roundToMinute(lastTransition + random() * 10 * DAY_MS);
		if (updatedAt <= now) activityAt.push(updatedAt);
	}
	activityAt.sort((left, right) => left - right);

	return {
		createdAt,
		categoryId: pickOne(random, categories).id,
		priority,
		causeId: random() < 0.12 ? null : pickWeighted(random, causes, [5, 3, 2, 1, 1]).id,
		statusHistory,
		firstAssignedAt: firstAssignedAt !== null && firstAssignedAt <= now ? firstAssignedAt : null,
		firstResponseAt: firstResponseAt !== null && firstResponseAt <= now ? firstResponseAt : null,
		dueAt: MOCK_SLA_ENABLED && slaDuration !== null ? createdAt + slaDuration : null,
		activityAt
	};
}

// Percorre o fluxo com intervalos aleatórios até o instante atual; algumas
// param no meio do fluxo, outras são canceladas e algumas concluídas são
// reabertas.
function createStatusHistory(
	random: () => number,
	createdAt: number,
	now: number
): MockStatusEntry[] {
	const history: MockStatusEntry[] = [{ status: statuses.received, at: createdAt }];
	let at = createdAt;

	for (const status of FLOW) {
		at += roundToMinute((0.3 + random() * 8) * DAY_MS);
		// Algumas solicitações param em uma etapa (backlog e "sem atualização").
		if (at > now || random() < 0.08) return history;

		if (random() < 0.03) {
			history.push({ status: statuses.cancelled, at });
			return history;
		}

		history.push({ status, at });
	}

	const reopenedAt = at + DAY_MS;
	if (random() < 0.08 && reopenedAt <= now) {
		history.push({ status: statuses.development, at: reopenedAt });
		const completedAgainAt = reopenedAt + 2 * DAY_MS;
		if (completedAgainAt <= now) history.push({ status: statuses.done, at: completedAgainAt });
	}

	return history;
}

// Gerador congruente linear: mesma semente, mesmos dados a cada carga.
function createRandom(seed: number): () => number {
	let state = seed;
	return () => {
		state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
		return state / 4_294_967_296;
	};
}

function pickOne<TItem>(random: () => number, items: readonly TItem[]): TItem {
	return items[Math.floor(random() * items.length)];
}

function pickWeighted<TItem>(
	random: () => number,
	items: readonly TItem[],
	weights: number[]
): TItem {
	const total = weights.reduce((sum, weight) => sum + weight, 0);
	let threshold = random() * total;
	for (const [index, item] of items.entries()) {
		threshold -= weights[index] ?? 0;
		if (threshold < 0) return item;
	}
	return items[items.length - 1];
}

function roundToMinute(milliseconds: number): number {
	return Math.round(milliseconds / MINUTE_MS) * MINUTE_MS;
}
