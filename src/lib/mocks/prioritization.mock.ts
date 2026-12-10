import { ApiError } from '$lib/types/result';
import {
	MAX_NOTE,
	MIN_NOTE,
	type CriterionNote,
	type CriterionNotes,
	type EvaluatePrioritizationResponse,
	type ListCriteriaResponse,
	type PrioritizationCriterion,
	type PrioritizationLevel,
	type PrioritizationSuggestion,
	type PrioritizationSuggestionCriterion,
	type PrioritizationSuggestionSource,
	type SuggestPrioritizationRequest,
	type SuggestPrioritizationResponse
} from '$lib/types/prioritization';

const mockCriteria: PrioritizationCriterion[] = [
	{ id: 'impacto_operacional', name: 'Impacto operacional', weight: 10 },
	{ id: 'risco_operacional', name: 'Risco operacional', weight: 10 },
	{ id: 'urgencia', name: 'Urgência', weight: 10 },
	{ id: 'volumetria', name: 'Volumetria', weight: 10 },
	{ id: 'esforco_manual', name: 'Esforço manual', weight: 10 },
	{ id: 'impacto_cliente', name: 'Impacto no cliente', weight: 10 },
	{ id: 'prazo_regulatorio', name: 'Prazo regulatório', weight: 10 },
	{ id: 'areas_impactadas', name: 'Áreas impactadas', weight: 10 },
	{ id: 'alinhamento_estrategico', name: 'Alinhamento estratégico', weight: 10 },
	{ id: 'complexidade_estimada', name: 'Complexidade estimada', weight: 10 }
];

// Simulação de persistência do Backend para que a reavaliação carregue as
// notas salvas durante a sessão de desenvolvimento (via /requests/:protocol/internal).
const savedNotesByProtocol = new Map<string, CriterionNotes>();

export function getSavedPrioritizationNotes(protocol: string): CriterionNotes {
	return savedNotesByProtocol.get(protocol.toLowerCase().trim()) ?? {};
}

// RN-007: score = (Σ (nota × peso) / Σ peso) × 10, 1 casa decimal (10..50).
function computeScore(notes: CriterionNotes): number {
	const totalWeight = mockCriteria.reduce((total, criterion) => total + criterion.weight, 0);

	const weighted = mockCriteria.reduce((total, criterion) => {
		return total + (notes[criterion.id] ?? 0) * criterion.weight;
	}, 0);

	const raw = totalWeight > 0 ? (weighted / totalWeight) * 10 : 0;
	return Math.round(raw * 10) / 10;
}

// RN-008: faixas contíguas de classificação (10.0–20.0 Baixa | 20.1–30.0 Média |
// 30.1–40.0 Alta | 40.1–50.0 Crítica).
function classify(score: number): PrioritizationLevel {
	if (score > 40) return 'Crítica';
	if (score > 30) return 'Alta';
	if (score > 20) return 'Média';
	return 'Baixa';
}

export function computePrioritizationResult(notes: CriterionNotes): {
	score: number;
	classification: PrioritizationLevel;
} {
	const score = computeScore(notes);
	return { score, classification: classify(score) };
}

// GET /prioritization/criteria — lista os critérios ativos e seus pesos.
export function getPrioritizationCriteriaMock(): Promise<ListCriteriaResponse> {
	const criteria = mockCriteria.map(({ id, name, weight }) => ({ id, name, weight }));
	return Promise.resolve({ criteria });
}

// PUT /prioritization/:protocol/score — calcula no "servidor" (mock) e persiste.
export function savePrioritizationMock(
	protocol: string,
	notes: CriterionNotes
): Promise<EvaluatePrioritizationResponse> {
	const normalized = protocol.toLowerCase().trim();

	if (notes && typeof notes === 'object' && !Array.isArray(notes)) {
		savedNotesByProtocol.set(normalized, notes);
	}

	const { score, classification } = computePrioritizationResult(notes);

	return Promise.resolve({
		protocol,
		score,
		classification,
		calculatedAt: new Date().toISOString(),
		calculatedBy: 103
	});
}

// ---- Sugestão de prioridade (RF30) ----

// Justificativa fixa das regras v1 (637 caracteres), a mesma devolvida pelo
// backend. Fica somente leitura na UI e cabe no limite de 1.000.
export const PRIORITIZATION_SUGGESTION_JUSTIFICATION =
	'impacto_operacional = operationalImpact (10) + perceivedCriticality (5); risco_operacional = hasManualControls (10) + mainRisks (5); urgencia = desiredDeadline (10) + executionFrequency (5); volumetria = approximateVolume (10) + peopleInvolved (5); esforco_manual = estimatedMonthlyEffort (10) + averageDuration (5); impacto_cliente = clientImpact (10) + operationalImpact (5); prazo_regulatorio = desiredDeadline (10) + mainRisks (5); areas_impactadas = dependsOnOtherAreas (10) + otherAreasDetail (5); alinhamento_estrategico = justification (10) + requestType (5); complexidade_estimada = preliminaryComplexity (10) + processSteps (5)';

const PRIMARY_SIGNAL_WEIGHT = 10;
const SECONDARY_SIGNAL_WEIGHT = 5;

type MockSuggestionSource = {
	field: string;
	score: CriterionNote;
	isDefault?: boolean;
};

const MOCK_SUGGESTION_SOURCES: Record<
	string,
	{ primary: MockSuggestionSource; secondary: MockSuggestionSource }
> = {
	impacto_operacional: {
		primary: { field: 'operationalImpact', score: 4 },
		secondary: { field: 'perceivedCriticality', score: 4 }
	},
	risco_operacional: {
		primary: { field: 'hasManualControls', score: 5 },
		secondary: { field: 'mainRisks', score: 3, isDefault: true }
	},
	urgencia: {
		primary: { field: 'desiredDeadline', score: 5 },
		secondary: { field: 'executionFrequency', score: 5 }
	},
	volumetria: {
		primary: { field: 'approximateVolume', score: 4 },
		secondary: { field: 'peopleInvolved', score: 2 }
	},
	esforco_manual: {
		primary: { field: 'estimatedMonthlyEffort', score: 3, isDefault: true },
		secondary: { field: 'averageDuration', score: 3, isDefault: true }
	},
	impacto_cliente: {
		primary: { field: 'clientImpact', score: 3, isDefault: true },
		secondary: { field: 'operationalImpact', score: 4 }
	},
	prazo_regulatorio: {
		primary: { field: 'desiredDeadline', score: 5 },
		secondary: { field: 'mainRisks', score: 3, isDefault: true }
	},
	areas_impactadas: {
		primary: { field: 'dependsOnOtherAreas', score: 3 },
		secondary: { field: 'otherAreasDetail', score: 3, isDefault: true }
	},
	alinhamento_estrategico: {
		primary: { field: 'justification', score: 3, isDefault: true },
		secondary: { field: 'requestType', score: 4 }
	},
	complexidade_estimada: {
		primary: { field: 'preliminaryComplexity', score: 3, isDefault: true },
		secondary: { field: 'processSteps', score: 3, isDefault: true }
	}
};

function buildSuggestionSource(
	source: MockSuggestionSource,
	weight: number
): PrioritizationSuggestionSource {
	return {
		field: source.field,
		weight,
		score: source.score,
		isDefault: source.isDefault ?? false
	};
}

function buildSuggestionCriterion(
	criterion: PrioritizationCriterion,
	sources: PrioritizationSuggestionSource[]
): PrioritizationSuggestionCriterion {
	const activeSources = sources.filter((source) => !source.isDefault);
	const isDefault = activeSources.length === 0;
	const totalWeight = activeSources.reduce((total, source) => total + source.weight, 0);
	const weightedScore = activeSources.reduce(
		(total, source) => total + source.weight * source.score,
		0
	);
	const note = isDefault
		? (3 as CriterionNote)
		: (Math.min(
				MAX_NOTE,
				Math.max(MIN_NOTE, Math.round(weightedScore / totalWeight))
			) as CriterionNote);

	return {
		id: criterion.id,
		name: criterion.name,
		weight: criterion.weight,
		note,
		isDefault,
		sources
	};
}

function buildSuggestion(preliminaryComplexity: string | undefined): PrioritizationSuggestion {
	const hasDraftComplexity = Boolean(preliminaryComplexity?.trim());
	const criteria = mockCriteria.map((criterion) => {
		const fixture = MOCK_SUGGESTION_SOURCES[criterion.id];
		const sources = [
			buildSuggestionSource(fixture.primary, PRIMARY_SIGNAL_WEIGHT),
			buildSuggestionSource(fixture.secondary, SECONDARY_SIGNAL_WEIGHT)
		];

		if (criterion.id === 'complexidade_estimada') {
			sources[0] = {
				field: 'preliminaryComplexity',
				weight: PRIMARY_SIGNAL_WEIGHT,
				score: hasDraftComplexity ? 5 : 3,
				isDefault: !hasDraftComplexity
			};
		}

		return buildSuggestionCriterion(criterion, sources);
	});

	const notes = Object.fromEntries(
		criteria.map((criterion) => [criterion.id, criterion.note])
	) as Record<string, CriterionNote>;
	const { score, classification } = computePrioritizationResult(notes);

	return {
		notes,
		score,
		maxScore: mockCriteria.length * MAX_NOTE,
		classification,
		justification: PRIORITIZATION_SUGGESTION_JUSTIFICATION,
		rulesVersion: 'rules-v1',
		criteria
	};
}

export type PrioritizationSuggestionMockScenario = 'success' | 'error';

let suggestionScenario: PrioritizationSuggestionMockScenario = 'success';

// Hook de desenvolvimento/teste: alterna sucesso e erro sem mudar o contrato
// consumido pela API.
export function __setPrioritizationSuggestionMockScenario(
	next: PrioritizationSuggestionMockScenario
): void {
	suggestionScenario = next;
}

export function __resetPrioritizationSuggestionMockScenario(): void {
	suggestionScenario = 'success';
}

const MOCK_SUGGESTION_LATENCY_MS = 400;

function delaySuggestion<T>(value: T): Promise<T> {
	return new Promise((resolve) => setTimeout(() => resolve(value), MOCK_SUGGESTION_LATENCY_MS));
}

export function suggestPrioritizationMock(
	protocol: string,
	payload?: SuggestPrioritizationRequest
): Promise<SuggestPrioritizationResponse> {
	return delaySuggestion(undefined).then(() => {
		if (suggestionScenario === 'error') {
			throw new ApiError(
				500,
				'Não foi possível calcular a sugestão de prioridade. Continue preenchendo manualmente.'
			);
		}

		return {
			protocol,
			suggestion: structuredClone(buildSuggestion(payload?.triageDraft?.preliminaryComplexity))
		};
	});
}
