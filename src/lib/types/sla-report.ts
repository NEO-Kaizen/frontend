// Contrato RF15 (#373) — Relatório de SLA e gargalos, Fase A:
// GET /reports/sla, /reports/sla/requests, /reports/sla.csv e /reports/sla.xlsx.
// O backend devolve tudo calculado:
// a UI não soma intervalos, não calcula percentis e não mapeia Status para
// etapa. Durações em milissegundos inteiros; datas em ISO 8601 UTC.

// Catálogo fixo de etapas (politicas-sla.md §3.1): o ID é a identidade; a chave
// é só legível. A posição no array é `stageId - 1`.
export const SLA_STAGE_KEYS = [
	'assignment',
	'triage',
	'mapping',
	'development',
	'homologation'
] as const;

export type SlaStageKey = (typeof SLA_STAGE_KEYS)[number];
export type SlaStageId = 1 | 2 | 3 | 4 | 5;

// Destino da distribuição (`assignment`): 2 = triagem, 3 = mapeamento.
export type SlaAssignmentTargetId = 2 | 3;

// Fase A: sempre `calendar` (tempo corrido). `business` chega com o motor.
export type SlaReportTimeBasis = 'calendar' | 'business';

// Modos dos Status sem etapa listados no relatório (politicas-sla.md §3.3). `close_terminal`
// e `none` não entram.
export const SLA_NON_STAGE_MODES = ['pause', 'wait', 'close_cycle', 'close_cycle_wait'] as const;
export type SlaNonStageMode = (typeof SLA_NON_STAGE_MODES)[number];

// Filtros como chegam da URL (mesmo padrão de `DashboardQuery`). `priorityId`
// aceita `unassigned` (não priorizada).
export interface SlaReportQuery {
	from?: string;
	to?: string;
	categoryId?: string;
	priorityId?: string;
}

export interface SlaReportFilters {
	from: string | null;
	to: string | null;
	categoryId: number | null;
	priorityId: number | 'unassigned' | null;
}

// Adendo ao contrato: opções dos selects de filtro, como no dashboard.
export interface SlaReportFilterOptions {
	categories: Array<{ id: number; name: string }>;
	priorities: Array<{ id: number; label: string }>;
}

// Só solicitações que já saíram da etapa/Status. Sem nenhuma, média e p90 são null.
export interface SlaReportTimeStats {
	completedCount: number;
	averageMs: number | null;
	p90Ms: number | null;
}

export interface SlaReportOldestRequest {
	protocol: string;
	statusId: number;
	statusName: string;
	enteredAt: string;
	ageMs: number;
}

// Estado atual (pontos de acúmulo): ignora o período, respeita categoria e prioridade.
export interface SlaReportCurrent {
	count: number;
	averageAgeMs: number | null;
	// Até 5, da mais antiga para a mais nova.
	oldest: SlaReportOldestRequest[];
}

export interface SlaReportStageRow {
	stageId: SlaStageId;
	stageKey: SlaStageKey;
	// Preenchido só em `assignment`.
	nextStageId: SlaAssignmentTargetId | null;
	timeStats: SlaReportTimeStats;
	current: SlaReportCurrent;
	// Fase B: conformidade da etapa.
	sla: null;
}

export interface SlaReportStatusRow {
	statusId: number;
	statusName: string;
	slaMode: SlaNonStageMode;
	timeStats: SlaReportTimeStats;
	current: SlaReportCurrent;
}

// Linha do relatório cuja lista completa é pedida: uma etapa ou um Status sem etapa.
export type SlaReportRowRef =
	{ stageId: SlaStageId; nextStageId: SlaAssignmentTargetId | null } | { statusId: number };

// Lista completa das solicitações em andamento de uma linha, da mais antiga
// para a mais nova. Como o acúmulo, ignora o período e respeita os demais filtros.
export interface SlaReportRequestsQuery {
	row: SlaReportRowRef;
	filters: SlaReportQuery;
	page: number;
	pageSize: number;
}

export interface SlaReportRequestsPage {
	items: SlaReportOldestRequest[];
	page: number;
	pageSize: number;
	total: number;
	totalPages: number;
}

export type SlaReportFileFormat = 'csv' | 'xlsx';

export interface SlaReportResponse {
	calculatedAt: string;
	timeBasis: SlaReportTimeBasis;
	filters: SlaReportFilters;
	filterOptions: SlaReportFilterOptions;
	population: {
		requestCount: number;
		unreconstructableCount: number;
	};
	stages: SlaReportStageRow[];
	nonStageStatuses: SlaReportStatusRow[];
	// Fase B.
	sla: null;
}
