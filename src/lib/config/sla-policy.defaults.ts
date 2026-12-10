import type {
	SlaConsumptionTrigger,
	SlaDevelopmentParams,
	SlaCalendar,
	SlaAssignmentMatrix,
	SlaMatrixValues,
	SlaPolicyDraft,
	SlaPolicyMatrix,
	SlaPolicyView,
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
	return { critical: 8, high: 16, medium: 24, low: 40 };
}

function mappingMatrix(): SlaMatrixValues {
	return { critical: 24, high: 40, medium: 56, low: 80 };
}

function homologationMatrix(): SlaMatrixValues {
	return triageMatrix();
}

function assignmentMatrix(): SlaAssignmentMatrix {
	return {
		triage: matrixValues(4),
		mapping: matrixValues(4)
	};
}

export const DEFAULT_SLA_STAGE_ENABLED: SlaStageEnabled = {
	assignment: true,
	triage: true,
	mapping: true,
	development: true,
	homologation: true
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
	intervals: [1, 2, 3, 4, 5].flatMap((weekday) => [
		{ weekday, startTime: '09:00', endTime: '12:00' },
		{ weekday, startTime: '13:00', endTime: '18:00' }
	]),
	holidays: []
};

export const DEFAULT_SLA_CONSUMPTION_TRIGGERS: SlaConsumptionTrigger[] = [
	{ stageKey: 'assignment', thresholdPercent: 70 },
	{ stageKey: 'assignment', thresholdPercent: 90 },
	{ stageKey: 'assignment', thresholdPercent: 100 },
	{ stageKey: 'triage', thresholdPercent: 70 },
	{ stageKey: 'triage', thresholdPercent: 90 },
	{ stageKey: 'triage', thresholdPercent: 100 },
	{ stageKey: 'mapping', thresholdPercent: 70 },
	{ stageKey: 'mapping', thresholdPercent: 90 },
	{ stageKey: 'mapping', thresholdPercent: 100 },
	{ stageKey: 'homologation', thresholdPercent: 70 },
	{ stageKey: 'homologation', thresholdPercent: 90 },
	{ stageKey: 'homologation', thresholdPercent: 100 },
	{ stageKey: 'development', thresholdPercent: 70 },
	{ stageKey: 'development', thresholdPercent: 90 },
	{ stageKey: 'development', thresholdPercent: 100 }
];

export const DEFAULT_SLA_POLICY_VIEW: SlaPolicyView = {
	id: 'default',
	versionNumber: 1,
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

export function toSlaPolicyDraft(version: SlaPolicyView): SlaPolicyDraft {
	return {
		justification: '',
		slaEnabled: structuredClone(version.slaEnabled),
		matrix: structuredClone(version.matrix),
		development: structuredClone(version.development),
		calendar: structuredClone(version.calendar),
		consumptionTriggers: structuredClone(version.consumptionTriggers)
	};
}
