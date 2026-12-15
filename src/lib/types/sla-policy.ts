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

/**
 * Unidades federativas e seus prefixos de dois dígitos na codificação de
 * municípios do IBGE (ex.: São Paulo = 35). Espelha o contrato do backend
 * (backend#344): o `scopeValue` estadual é a UF; o municipal é o código
 * IBGE de 7 dígitos, cujo prefixo precisa ser o de uma UF conhecida.
 */
export const SLA_FEDERATION_UNITS = {
	RO: '11',
	AC: '12',
	AM: '13',
	RR: '14',
	PA: '15',
	AP: '16',
	TO: '17',
	MA: '21',
	PI: '22',
	CE: '23',
	RN: '24',
	PB: '25',
	PE: '26',
	AL: '27',
	SE: '28',
	BA: '29',
	MG: '31',
	ES: '32',
	RJ: '33',
	SP: '35',
	PR: '41',
	SC: '42',
	RS: '43',
	MS: '50',
	MT: '51',
	GO: '52',
	DF: '53'
} as const satisfies Record<string, string>;

export type SlaFederationUnit = keyof typeof SLA_FEDERATION_UNITS;

export const SLA_FEDERATION_UNIT_CODES = Object.keys(SLA_FEDERATION_UNITS) as SlaFederationUnit[];

export const SLA_IBGE_UF_PREFIXES: ReadonlySet<string> = new Set(
	Object.values(SLA_FEDERATION_UNITS)
);

/** Prefixo IBGE → UF (inverso de `SLA_FEDERATION_UNITS`), para derivar a UF de um código de município. */
export const SLA_FEDERATION_UNIT_BY_IBGE_PREFIX: Record<string, SlaFederationUnit> =
	Object.fromEntries(
		(Object.entries(SLA_FEDERATION_UNITS) as [SlaFederationUnit, string][]).map(([uf, prefix]) => [
			prefix,
			uf
		])
	);

/** Nome completo de cada UF, para os rótulos do seletor de abrangência estadual. */
export const SLA_FEDERATION_UNIT_LABELS: Record<SlaFederationUnit, string> = {
	RO: 'Rondônia',
	AC: 'Acre',
	AM: 'Amazonas',
	RR: 'Roraima',
	PA: 'Pará',
	AP: 'Amapá',
	TO: 'Tocantins',
	MA: 'Maranhão',
	PI: 'Piauí',
	CE: 'Ceará',
	RN: 'Rio Grande do Norte',
	PB: 'Paraíba',
	PE: 'Pernambuco',
	AL: 'Alagoas',
	SE: 'Sergipe',
	BA: 'Bahia',
	MG: 'Minas Gerais',
	ES: 'Espírito Santo',
	RJ: 'Rio de Janeiro',
	SP: 'São Paulo',
	PR: 'Paraná',
	SC: 'Santa Catarina',
	RS: 'Rio Grande do Sul',
	MS: 'Mato Grosso do Sul',
	MT: 'Mato Grosso',
	GO: 'Goiás',
	DF: 'Distrito Federal'
};

export interface SlaHoliday {
	date: string;
	name: string;
	scope: SlaHolidayScope;
	scopeValue: string | null;
	description: string | null;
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

/** Resposta de `GET /sla-policy/timezones`: formas canônicas IANA aceitas no calendário. */
export interface SlaTimezoneListResponse {
	data: string[];
}

/**
 * Corpo opcional de `POST /sla-policy/versions/{id}/activate`: sem
 * justificativa, a auditoria usa a da criação da versão; informada, registra
 * o motivo daquele ato — em especial a reativação de uma substituída.
 */
export interface ActivateSlaPolicyVersionRequest {
	justification?: string;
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
