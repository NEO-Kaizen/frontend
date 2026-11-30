export type DashboardStatusTone = 'error' | 'success' | 'info' | 'warning' | 'neutral';
export type DashboardSituation = 'open' | 'closed' | 'overdue' | 'unassigned';

export interface DashboardQuery {
	from?: string;
	to?: string;
	situation?: DashboardSituation;
	statusId?: string;
	categoryId?: string;
	priorityId?: string;
}

// Situação atual da operação inteira: ignora todos os filtros (inclusive o
// período). `open` também representa "Solicitações abertas no momento".
// `overdue` é `null` enquanto o SLA não estiver implementado.
export interface DashboardSummary {
	total: number;
	open: number;
	closed: number;
	overdue: number | null;
	unassigned: number;
}

export interface DashboardStatusMetric {
	id: number;
	name: string;
	count: number;
	tone: DashboardStatusTone;
	closesRequest: boolean;
}

export interface DashboardPriorityMetric {
	id: number | null;
	label: 'Baixa' | 'Média' | 'Alta' | 'Crítica' | 'Não priorizada';
	count: number;
}

export interface DashboardFilterOptions {
	statuses: Array<{ id: number; name: string }>;
	categories: Array<{ id: number; name: string }>;
	priorities: Array<{
		id: number;
		label: Exclude<DashboardPriorityMetric['label'], 'Não priorizada'>;
	}>;
}

export interface DashboardCategoryMetric {
	id: number;
	name: string;
	count: number;
}

export interface DashboardTrendPoint {
	period: string;
	count: number;
}

// Indicadores do RF03 (contrato dashboard-indicators). Datas em ISO 8601 UTC,
// durações em milissegundos inteiros e taxas entre 0 e 1. Médias e taxas sem
// denominador chegam como `null` — nunca como 0.
export type DashboardGranularity = 'day' | 'week' | 'month';

export interface DashboardPeriod {
	startAt: string;
	endAt: string;
	granularity: DashboardGranularity;
}

export interface DashboardSettings {
	slaAlertWindowMs: number | null;
	inactivityThresholdMs: number;
}

export interface DashboardOverview {
	created: number;
	completed: number;
	overdue: number | null;
}

export interface DashboardSlaMetrics {
	completedWithSla: number;
	completedOnTime: number;
	complianceRate: number | null;
	completedLate: number;
	atRisk: number;
}

// Tempos médios: não dependem do SLA e são retornados sempre. A primeira
// resposta é o registro da triagem.
export interface DashboardServiceTimes {
	averageHandlingMs: number | null;
	averageFirstResponseMs: number | null;
	averageResolutionMs: number | null;
}

export interface DashboardOperationalMetrics {
	backlog: number;
	backlogAtStart: number;
	resolutionRate: number | null;
	unassigned: number;
	stale: number;
}

// `period`: `YYYY-MM-DD` (dia ou segunda-feira da semana ISO) ou `YYYY-MM`.
export interface DashboardFlowPoint {
	period: string;
	created: number;
	completed: number;
}

// Pareto por categoria (a "causa" do RF03 é a categoria vigente).
export interface DashboardCategoryParetoMetric {
	id: number;
	name: string;
	count: number;
	share: number;
	cumulativeShare: number;
}

export interface DashboardStrategicMetrics {
	inflowVsCompletion: DashboardFlowPoint[];
	statusAtPeriodEnd: DashboardStatusMetric[];
	priorityCreated: DashboardPriorityMetric[];
	categoryPareto: DashboardCategoryParetoMetric[];
}

// `sla === null`: SLA ainda não implementado/configurado.
export interface DashboardIndicators {
	period: DashboardPeriod;
	settings: DashboardSettings;
	overview: DashboardOverview;
	sla: DashboardSlaMetrics | null;
	serviceTimes: DashboardServiceTimes;
	operational: DashboardOperationalMetrics;
	strategic: DashboardStrategicMetrics;
}

// Resposta crua de `GET /reports/dashboard`. Os blocos do RF03 chegam como
// `unknown` e são validados pelo service antes do uso.
export interface DashboardApiResponse extends Omit<DashboardResponse, 'indicators'> {
	period?: unknown;
	settings?: unknown;
	overview?: unknown;
	sla?: unknown;
	serviceTimes?: unknown;
	operational?: unknown;
	strategic?: unknown;
}

// Resposta já validada pelo service. `indicators === null`: os blocos do
// RF03 estão ausentes ou fora do contrato (transição com o backend).
export interface DashboardResponse {
	indicators: DashboardIndicators | null;
	filters: {
		from: string | null;
		to: string | null;
		situation: DashboardSituation | null;
		statusId: number | null;
		categoryId: number | null;
		priorityId: number | 'unassigned' | null;
	};
	filterOptions: DashboardFilterOptions;
	summary: DashboardSummary;
	byStatus: DashboardStatusMetric[];
	byPriority: DashboardPriorityMetric[];
	byCategory: DashboardCategoryMetric[];
	openedOverTime: DashboardTrendPoint[];
}

// Série de um gráfico com várias séries (entradas x conclusões) ou combinado
// (Pareto: barras de volume + linha de % acumulado). `axis: 'percent'` usa o
// eixo secundário, com valores entre 0 e 1.
export interface DashboardChartSeries {
	label: string;
	values: number[];
	color: string;
	type: 'bar' | 'line';
	axis?: 'count' | 'percent';
}
