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
	overdueRequests: number;
	stoppedRequests?: number;
	slaOverdueRequests?: number;
	slaIndeterminateRequests?: number;
	attentionRequests?: number;
}

// `'nenhum'` é o sentinela para solicitações ainda sem prioridade calculada
// (`priority === null`), espelhando `'unassigned'` em `assigneeId`.
export type PriorityFilter = RequestPriority | 'nenhum';

export type MonitoringFilter = 'stopped' | 'overdue' | 'attention' | 'indeterminate';

export interface QueueFilterQuery {
	search?: string;
	status?: RequestStatus;
	priority?: PriorityFilter;
	assigneeId?: string | 'unassigned';
}

export type QueueQuery = PaginationQuery & QueueFilterQuery & { monitoring?: MonitoringFilter };

export type QueueFiltersState = {
	status: string;
	priority: string;
	assignee: string;
	monitoring: string;
	search: string;
};

export interface QueueMonitoring {
	isStopped: boolean;
	isSlaOverdue: boolean | null;
	requiresAttention: boolean;
	entryOrder: number;
	lastActivityAt: string;
	ageMilliseconds: number;
	idleMilliseconds: number;
}

export interface QueueItem extends RequestSummary {
	monitoring?: QueueMonitoring | null;
	requesterEmail: string;
	assigneeId: string | null;
	mappingAssigneeId?: string | null;
	mappingAssigneeName?: string | null;
}

export interface QueueAssignee {
	id: string;
	name: string;
}

export interface QueueResponse extends PaginatedResponse<QueueItem> {
	assignees: QueueAssignee[];
}
