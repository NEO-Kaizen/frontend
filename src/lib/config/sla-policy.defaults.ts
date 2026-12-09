import type {
	SlaAssignmentMatrix,
	SlaCalendar,
	SlaConsumptionTrigger,
	SlaDevelopmentParams,
	SlaMatrixValues,
	SlaPolicyDraft,
	SlaPolicyMatrix,
	SlaPolicyVersion,
	SlaStageEnabled
} from '$lib/types/sla-policy';

function matrixValues(defaultHours: number): SlaMatrixValues {
	return {
		critical: defaultHours,
		high: defaultHours,
		medium: defaultHours,
		low: defaultHours
	};
}

function triageMatrix(): SlaMatrixValues {
	return { critical: 16, high: 16, medium: 16, low: 16 };
}

function mappingMatrix(): SlaMatrixValues {
	return { critical: 24, high: 40, medium: 56, low: 80 };
}

function homologationMatrix(): SlaMatrixValues {
	return { critical: 24, high: 40, medium: 56, low: 80 };
}

function assignmentMatrix(): SlaAssignmentMatrix {
	return {
		triage: { critical: 4, high: 4, medium: 4, low: 4 },
		mapping: { critical: 4, high: 4, medium: 4, low: 4 }
	};
}

export const DEFAULT_SLA_STAGE_ENABLED: SlaStageEnabled = {
	assignment: true,
	triage: true,
	mapping: true,
	homologation: true,
	development: true
};

export const DEFAULT_SLA_DEVELOPMENT_PARAMS: SlaDevelopmentParams = {
	defaultHours: 40,
	minHours: 4,
	maxHours: 160
};

export const DEFAULT_SLA_MATRIX: SlaPolicyMatrix = {
	assignment: assignmentMatrix(),
	triage: triageMatrix(),
	mapping: mappingMatrix(),
	homologation: homologationMatrix()
};

export const DEFAULT_SLA_CALENDAR: SlaCalendar = {
	timezone: 'America/Sao_Paulo',
	businessIntervals: [
		{ start: '09:00', end: '12:00' },
		{ start: '13:00', end: '18:00' }
	],
	holidays: []
};

export const DEFAULT_SLA_CONSUMPTION_TRIGGERS: SlaConsumptionTrigger[] = [
	{ stage: 'assignment', thresholdPercent: 70 },
	{ stage: 'assignment', thresholdPercent: 90 },
	{ stage: 'assignment', thresholdPercent: 100 },
	{ stage: 'triage', thresholdPercent: 70 },
	{ stage: 'triage', thresholdPercent: 90 },
	{ stage: 'triage', thresholdPercent: 100 },
	{ stage: 'mapping', thresholdPercent: 70 },
	{ stage: 'mapping', thresholdPercent: 90 },
	{ stage: 'mapping', thresholdPercent: 100 },
	{ stage: 'homologation', thresholdPercent: 70 },
	{ stage: 'homologation', thresholdPercent: 90 },
	{ stage: 'homologation', thresholdPercent: 100 },
	{ stage: 'development', thresholdPercent: 70 },
	{ stage: 'development', thresholdPercent: 90 },
	{ stage: 'development', thresholdPercent: 100 }
];

export const DEFAULT_SLA_POLICY_VERSION: SlaPolicyVersion = {
	id: 'default',
	status: 'active',
	effectiveAt: null,
	cutoffAt: null,
	createdAt: null,
	createdBy: null,
	justification: null,
	slaEnabled: structuredClone(DEFAULT_SLA_STAGE_ENABLED),
	matrix: structuredClone(DEFAULT_SLA_MATRIX),
	development: structuredClone(DEFAULT_SLA_DEVELOPMENT_PARAMS),
	calendar: structuredClone(DEFAULT_SLA_CALENDAR),
	consumptionTriggers: structuredClone(DEFAULT_SLA_CONSUMPTION_TRIGGERS)
};

export function toSlaPolicyDraft(version: SlaPolicyVersion): SlaPolicyDraft {
	return {
		justification: '',
		slaEnabled: structuredClone(version.slaEnabled),
		matrix: structuredClone(version.matrix),
		development: structuredClone(version.development)
	};
}
