export type SlaPriority = 'low' | 'medium' | 'high' | 'critical';

export const SLA_PRIORITIES = ['low', 'medium', 'high', 'critical'] as const;

export const SLA_PRIORITY_LABELS: Record<SlaPriority, string> = {
	low: 'Baixa',
	medium: 'Média',
	high: 'Alta',
	critical: 'Crítica'
};

export type SlaAssignmentContext = 'triage' | 'mapping';

export const SLA_ASSIGNMENT_CONTEXTS = ['triage', 'mapping'] as const;

export const SLA_ASSIGNMENT_CONTEXT_LABELS: Record<SlaAssignmentContext, string> = {
	triage: 'Distribuição para triagem',
	mapping: 'Distribuição para mapeamento'
};

export type SlaMatrixStage = 'triage' | 'mapping' | 'homologation';

export const SLA_MATRIX_STAGES = ['triage', 'mapping', 'homologation'] as const;

export const SLA_STAGE_LABELS: Record<SlaMatrixStage | 'assignment' | 'development', string> = {
	assignment: 'Distribuição/atribuição',
	triage: 'Triagem',
	mapping: 'Mapeamento',
	homologation: 'Homologação',
	development: 'Desenvolvimento'
};

export type SlaStageToggle = 'assignment' | SlaMatrixStage | 'development';

export const SLA_STAGE_TOGGLES = [
	'assignment',
	'triage',
	'mapping',
	'homologation',
	'development'
] as const;

export type SlaStageEnabled = Record<SlaStageToggle, boolean>;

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

export interface SlaDevelopmentParams {
	defaultHours: number;
	minHours: number;
	maxHours: number;
}

export interface SlaCalendarInterval {
	start: string;
	end: string;
}

export type SlaHolidayScope = 'national' | 'state' | 'municipal';

export interface SlaHoliday {
	date: string;
	scope: SlaHolidayScope;
	description: string;
}

export interface SlaCalendar {
	timezone: string;
	businessIntervals: SlaCalendarInterval[];
	holidays: SlaHoliday[];
}

export interface SlaConsumptionTrigger {
	stage: SlaStageToggle;
	thresholdPercent: number;
}

export type SlaPolicyStatus = 'draft' | 'active' | 'superseded';

export interface SlaPolicyVersion {
	id: string;
	status: SlaPolicyStatus;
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
}

export interface CreateSlaPolicyVersionRequest extends SlaPolicyDraft {}

export type SlaPolicyLoadError = {
	status?: number;
	code?: string;
	message: string;
};
