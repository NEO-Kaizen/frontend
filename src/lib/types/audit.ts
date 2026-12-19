// Contrato de comunicação Frontend ↔ Backend do Histórico de Auditoria
// (backend/docs/audit-history-contract.md): GET /audit-history (listagem
// paginada) e GET /audit-history/:id (detalhe). Os campos espelham a API
// fielmente (snake_case); rótulos de exibição ficam em `lib/audit`.

// Entidades auditáveis — chaves do auditCatalog do backend.
export type AuditEntityType =
	| 'user'
	| 'prioritization'
	| 'request'
	| 'mapping'
	| 'settings'
	| 'pending_item'
	| 'sla_pause'
	| 'queue'
	| 'reports'
	| 'profile'
	| 'conversation'
	| 'conversation_message'
	| 'sla_policy'
	| 'sla_calendar'
	| 'sla_holiday'
	| 'sla_alert_rule'
	| 'report';

// Ator do evento. `kind: "system"` equivale a ação sem ator humano (UI: "Sistema");
// `kind: "requester"` é o solicitante (inclusive anônimo). `displayName` já vem
// resolvido pelo backend.
export interface AuditActor {
	kind: 'system' | 'user' | 'requester';
	userId: number | null;
	displayName: string | null;
}

export interface AuditHistoryQuery {
	page?: number;
	limit?: number;
	entityType?: AuditEntityType;
	from?: string;
	to?: string;
	user?: string;
	actionType?: string;
	search?: string;
	order?: 'asc' | 'desc';
}

// Filtros aplicáveis pelo popover da tela (a busca textual é separada).
export interface LogFiltersState {
	user?: string;
	from?: string;
	to?: string;
	actionType?: string;
	entityType?: AuditEntityType;
	order: 'asc' | 'desc';
}

// Item da tabela de histórico.
export interface AuditHistorySummary {
	audit_id: number;
	entity_type: string;
	entity_type_label: string;
	// O backend não envia descrição na listagem; o rótulo do tipo é o resumo.
	description?: string;
	action_type: string;
	actor: AuditActor;
	occurred_at: string;
}

export interface AuditActorOption {
	userId: number;
	displayName: string | null;
}

// Envelope da listagem. O backend não envia totalPages: o total de páginas é
// derivado com Math.ceil(total / limit).
export interface AuditHistoryListResponse {
	items: AuditHistorySummary[];
	total: number;
	page: number;
	limit: number;
	actors: AuditActorOption[];
}

// Detalhe completo do evento — alimenta o modal aberto ao clicar no log.
export interface AuditHistoryDetail {
	audit_id: number;
	entity_type: string;
	entity_id: string;
	action_type: string;
	actor: AuditActor;
	previous_value: string | null;
	new_value: string | null;
	note: string | null;
	change_origin: string | null;
	occurred_at: string;
}

// ---- Auditoria por protocolo (contrato RF13 §3) ----
// GET /audit-logs/{protocol}: todos os registros com `entity_type = request`
// da solicitação, sem paginação. Não são só eventos de Status — a timeline de
// Status filtra por `STATUS_AUDIT_ACTION_TYPES`.

export const STATUS_AUDIT_ACTION_TYPES = [
	'request.status_change',
	'request.reopen',
	'request.override_status_admin',
	'request.triage',
	'request.access_denied'
] as const;

export type StatusAuditActionType = (typeof STATUS_AUDIT_ACTION_TYPES)[number];

// `previous_value`/`new_value` são nomes de Status nas transições simples.
// `change_origin`: `admin`, `internal`, `system`, `requester` ou outra origem
// cadastrada no backend — por isso `string`, não union fechada.
export interface RequestAuditEvent {
	audit_id: number;
	entity_type: string;
	entity_id: string;
	action_type: string;
	actor: AuditActor;
	previous_value: string | null;
	new_value: string | null;
	note: string | null;
	last_technical_message: string | null;
	ip_address: string | null;
	change_origin: string | null;
	occurred_at: string;
}
