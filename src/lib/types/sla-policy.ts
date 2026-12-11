export const SLA_STAGES = [
	'assignment',
	'triage',
	'mapping',
	'development',
	'homologation'
] as const;

export type SlaStageKey = (typeof SLA_STAGES)[number];

export const SLA_TARGET_STAGES = ['assignment', 'triage', 'mapping', 'homologation'] as const;

export type SlaTargetStageKey = (typeof SLA_TARGET_STAGES)[number];

export const SLA_STAGE_LABELS: Record<SlaStageKey, string> = {
	assignment: 'Distribuição/atribuição',
	triage: 'Triagem',
	mapping: 'Mapeamento',
	development: 'Desenvolvimento',
	homologation: 'Homologação'
};

export type SlaAssignmentContext = 'assignment_triage' | 'assignment_mapping';

export const SLA_ASSIGNMENT_CONTEXTS = ['assignment_triage', 'assignment_mapping'] as const;

export const SLA_ASSIGNMENT_CONTEXT_LABELS: Record<SlaAssignmentContext, string> = {
	assignment_triage: 'Distribuição para triagem',
	assignment_mapping: 'Distribuição para mapeamento'
};

export type SlaPolicyState = 'draft' | 'active' | 'superseded';

export const SLA_POLICY_STATES = ['draft', 'active', 'superseded'] as const;

export const SLA_POLICY_STATUS_LABELS: Record<SlaPolicyState, string> = {
	draft: 'Rascunho',
	active: 'Vigente',
	superseded: 'Substituída'
};

export type SlaPolicyStatusFilter = 'all' | SlaPolicyState;

export type SlaPriority = 'low' | 'medium' | 'high' | 'critical';

export const SLA_PRIORITIES = ['low', 'medium', 'high', 'critical'] as const;

export const SLA_PRIORITY_LABELS: Record<SlaPriority, string> = {
	low: 'Baixa',
	medium: 'Média',
	high: 'Alta',
	critical: 'Crítica'
};

export const SLA_PRIORITY_IDS = [1, 2, 3, 4] as const;

export type SlaPriorityId = (typeof SLA_PRIORITY_IDS)[number];

export const SLA_PRIORITY_BY_ID: Record<SlaPriorityId, SlaPriority> = {
	1: 'low',
	2: 'medium',
	3: 'high',
	4: 'critical'
};

export const SLA_PRIORITY_ID_BY_PRIORITY: Record<SlaPriority, SlaPriorityId> = {
	low: 1,
	medium: 2,
	high: 3,
	critical: 4
};

export interface SlaStagePolicy {
	stageKey: SlaStageKey;
	slaEnabled: boolean;
}

export interface SlaTarget {
	stageKey: SlaTargetStageKey;
	context: SlaAssignmentContext | null;
	priorityId: SlaPriorityId;
	targetMinutes: number;
}

export interface SlaDevelopmentParams {
	defaultHours: number;
	minHours: number;
	maxHours: number;
}

export interface SlaCalendarInterval {
	weekday: number;
	startTime: string;
	endTime: string;
}

export const SLA_WEEKDAY_LABELS: Record<number, string> = {
	1: 'Segunda-feira',
	2: 'Terça-feira',
	3: 'Quarta-feira',
	4: 'Quinta-feira',
	5: 'Sexta-feira',
	6: 'Sábado',
	7: 'Domingo'
};

export type SlaHolidayScope = 'national' | 'state' | 'municipal';

export const SLA_HOLIDAY_SCOPES = ['national', 'state', 'municipal'] as const;

export const SLA_HOLIDAY_SCOPE_LABELS: Record<SlaHolidayScope, string> = {
	national: 'Nacional',
	state: 'Estadual',
	municipal: 'Municipal'
};

export interface SlaHoliday {
	date: string;
	scope: SlaHolidayScope;
	scopeValue: string | null;
	description: string;
}

export interface SlaCalendar {
	timezone: string;
	intervals: SlaCalendarInterval[];
	holidays: SlaHoliday[];
}

export interface SlaConsumptionTrigger {
	stageKey: SlaStageKey;
	thresholdPercent: number;
}

export const SLA_CONSUMPTION_TRIGGER_DEFAULT_THRESHOLDS = [70, 90, 100] as const;

export const SLA_CONSUMPTION_TRIGGER_NOTICE =
	'70% indicador visual de atenção; 90% notificação ao responsável pelo ciclo; 100% notificação ao responsável e aos Administradores, com marcação do vencimento. Cada limiar dispara no máximo uma vez por ciclo, sem escalonamento automático. Alterar metas, calendário ou feriados cria uma nova versão imutável.';

export interface SlaPolicyVersionSummary {
	versionId: number;
	versionNumber: number;
	state: SlaPolicyState;
	justification: string;
	createdBy: string;
	createdAt: string;
	activatedBy: string | null;
	activatedAt: string | null;
	effectiveFrom: string | null;
	cutoverAt: string | null;
}

export interface SlaPolicyVersionResponse extends SlaPolicyVersionSummary {
	stages: SlaStagePolicy[];
	targets: SlaTarget[];
	development: SlaDevelopmentParams;
	calendar: SlaCalendar;
	consumptionTriggers: SlaConsumptionTrigger[];
}

export interface SlaPolicyActiveResponse extends SlaPolicyVersionResponse {
	state: 'active';
	activatedBy: string;
	activatedAt: string;
	effectiveFrom: string;
	cutoverAt: string;
}

export interface CreateSlaPolicyVersionRequest {
	justification: string;
	stages: SlaStagePolicy[];
	targets: SlaTarget[];
	development: SlaDevelopmentParams;
	calendar: SlaCalendar;
	consumptionTriggers: SlaConsumptionTrigger[];
}

export interface SlaPolicyVersionListResponse {
	data: SlaPolicyVersionSummary[];
	page: number;
	pageSize: number;
	total: number;
	totalPages: number;
}

export interface ListSlaPolicyVersionsQuery {
	page?: number;
	pageSize?: number;
	state?: SlaPolicyState;
}

export type SlaStageEnabled = Record<SlaStageKey, boolean>;

export type SlaMatrixValues = Record<SlaPriority, number>;

export interface SlaAssignmentMatrix {
	triage: SlaMatrixValues;
	mapping: SlaMatrixValues;
}

export interface SlaPolicyMatrix {
	assignment: SlaAssignmentMatrix;
	triage: SlaMatrixValues;
	mapping: SlaMatrixValues;
	homologation: SlaMatrixValues;
}

export interface SlaPolicyView {
	id: string;
	versionNumber: number;
	status: SlaPolicyState;
	effectiveAt?: string | null;
	cutoffAt?: string | null;
	createdAt?: string | null;
	createdBy?: string | null;
	justification?: string | null;
	slaEnabled: SlaStageEnabled;
	matrix: SlaPolicyMatrix;
	development: SlaDevelopmentParams;
	calendar: SlaCalendar;
	consumptionTriggers: SlaConsumptionTrigger[];
}

export interface SlaPolicyDraft {
	justification: string;
	slaEnabled: SlaStageEnabled;
	matrix: SlaPolicyMatrix;
	development: SlaDevelopmentParams;
	calendar: SlaCalendar;
	consumptionTriggers: SlaConsumptionTrigger[];
}

export interface SlaPolicyHistoryQuery {
	state?: SlaPolicyState;
	page?: number;
	pageSize?: number;
}

export interface SlaPolicyHistoryPage {
	items: SlaPolicyVersionSummary[];
	page: number;
	pageSize: number;
	total: number;
	totalPages: number;
}

export type SlaPolicyLoadError = {
	status?: number;
	code?: string;
	message: string;
	fields?: Record<string, string>;
};
