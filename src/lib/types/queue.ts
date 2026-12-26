import type {
	PaginatedResponse,
	PaginationQuery,
	RequestPriority,
	RequestStatus,
	RequestSummary
} from './request';

export interface QueueMetricsResponse {
	totalRequests: number;
	unassignedRequests: number;
	inProgressRequests: number;
	overdueRequests: number | null;
	stoppedRequests?: number;
	/** Alias de compatibilidade com a mesma autoridade de `overdueRequests`. */
	slaOverdueRequests?: number | null;
	slaIndeterminateRequests?: number;
	slaUnavailableRequests?: number;
}

// `'nenhum'` é o sentinela para solicitações ainda sem prioridade calculada
// (`priority === null`), espelhando `'unassigned'` em `assigneeId`.
export type PriorityFilter = RequestPriority | 'nenhum';

export type MonitoringFilter = 'stopped' | 'overdue' | 'indeterminate';

/** Classificação publicada pelo Motor de SLA; o frontend nunca a recalcula. */
export type SlaClassification = 'em-curso' | 'no-limite' | 'violado' | 'cumprido';

export type SlaReasonCode =
	| 'sem-avaliacao'
	| 'sem-prioridade'
	| 'aguardando-publicacao'
	| 'politica-inaplicavel'
	| 'configuracao-incompleta'
	| 'historico-insuficiente'
	| 'informacao-insuficiente'
	| 'nao-classificado';

export interface SlaReason {
	code: SlaReasonCode;
	label: string;
	stage?: string;
	policyVersion?: string;
}
export type QueueSortField = 'createdAt' | 'priority' | 'status' | 'protocol';
export type QueueSortOrder = 'asc' | 'desc';

export interface QueueFilterQuery {
	search?: string;
	status?: RequestStatus;
	priority?: PriorityFilter;
	assigneeId?: string | 'unassigned';
	// Intervalo inclusivo em UTC (YYYY-MM-DD), comparado com `created_at`.
	createdFrom?: string;
	createdTo?: string;
	// Departamento do solicitante (texto livre, já com trim).
	department?: string;
	sortBy?: QueueSortField;
	sortOrder?: QueueSortOrder;
	// Filtro RF01 de monitoramento, aplicado pelo backend antes de paginar.
	monitoring?: MonitoringFilter;
}

export type QueueQuery = PaginationQuery & QueueFilterQuery;

export interface QueueMonitoring {
	isStopped: boolean;
	isSlaOverdue: boolean | null;
	slaClassification?: SlaClassification | null;
	slaReasons?: SlaReason[] | null;
	/** `valid`: resultado atual; `indeterminate`: sem resultado válido; `unavailable`: publicação indisponível. */
	slaState?: 'valid' | 'indeterminate' | 'unavailable';
	requiresAttention: boolean;
	entryOrder: number;
	lastActivityAt: string;
	ageMilliseconds: number;
	idleMilliseconds: number;
}

export type QueueFiltersState = {
	status: string;
	priority: string;
	assignee: string;
	department: string;
	dateFrom: string;
	dateTo: string;
	sortBy: QueueSortField;
	sortOrder: QueueSortOrder;
	/** Filtro RF01 de monitoramento; `all` não vai para a URL. */
	monitoring?: string;
};

export interface QueueItem extends RequestSummary {
	monitoring?: QueueMonitoring | null;
	requesterEmail: string;
	assigneeId: string | null;
}

export interface QueueAssignee {
	id: string;
	name: string;
}

export interface QueueResponse extends PaginatedResponse<QueueItem> {
	assignees: QueueAssignee[];
	// Departamentos distintos globais (não dependem de filtro/paginação), ordenados.
	// Opcional durante a transição, enquanto o backend não retorna o campo.
	departments?: string[];
}
