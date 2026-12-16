import {
	loadPrioritizationMockSaved,
	savePrioritizationMockSaved
} from '$lib/services/prioritization-draft.service';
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

const mockCriteria = [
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
] as const satisfies readonly PrioritizationCriterion[];

type MockCriterionId = (typeof mockCriteria)[number]['id'];

// Simulação de persistência do Backend para que a reavaliação carregue as
// notas salvas durante a sessão de desenvolvimento (via /requests/:protocol/internal).
const savedNotesByProtocol = new Map<string, CriterionNotes>();
const savedJustificationByProtocol = new Map<string, string>();

export function getSavedPrioritizationNotes(protocol: string): CriterionNotes {
	const normalized = protocol.toLowerCase().trim();
	return (
		loadPrioritizationMockSaved(normalized)?.notes ?? savedNotesByProtocol.get(normalized) ?? {}
	);
}

export function getSavedPrioritizationJustification(protocol: string): string {
	const normalized = protocol.toLowerCase().trim();
	return (
		loadPrioritizationMockSaved(normalized)?.justification ??
		savedJustificationByProtocol.get(normalized) ??
		''
	);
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
	notes: CriterionNotes,
	justification?: string
): Promise<EvaluatePrioritizationResponse> {
	const normalized = protocol.toLowerCase().trim();

	if (notes && typeof notes === 'object' && !Array.isArray(notes)) {
		savedNotesByProtocol.set(normalized, notes);
	}
	const trimmedJustification = justification?.trim() ?? '';
	if (trimmedJustification) savedJustificationByProtocol.set(normalized, trimmedJustification);
	else savedJustificationByProtocol.delete(normalized);

	const { score, classification } = computePrioritizationResult(notes);
	savePrioritizationMockSaved(normalized, {
		notes: { ...notes },
		justification: trimmedJustification,
		result: { score, maxScore: mockCriteria.length * MAX_NOTE, level: classification }
	});

	return Promise.resolve({
		protocol,
		score,
		classification,
		calculatedAt: new Date().toISOString(),
		calculatedBy: 103
	});
}

// ---- Sugestão de prioridade (RF30) ----

const PRIMARY_SIGNAL_WEIGHT = 10;
const SECONDARY_SIGNAL_WEIGHT = 5;
const COMPLEXITY_CRITERION_ID = 'complexidade_estimada';

type MockSuggestionSource = Omit<PrioritizationSuggestionSource, 'isDefault'> & {
	isDefault?: boolean;
};

const MOCK_SUGGESTION_SOURCES = {
	impacto_operacional: [
		{ field: 'operationalImpact', weight: PRIMARY_SIGNAL_WEIGHT, score: 4 },
		{ field: 'perceivedCriticality', weight: SECONDARY_SIGNAL_WEIGHT, score: 4 }
	],
	risco_operacional: [
		{ field: 'hasManualControls', weight: PRIMARY_SIGNAL_WEIGHT, score: 5 },
		{ field: 'mainRisks', weight: SECONDARY_SIGNAL_WEIGHT, score: 3, isDefault: true }
	],
	urgencia: [
		{ field: 'desiredDeadline', weight: PRIMARY_SIGNAL_WEIGHT, score: 5 },
		{ field: 'executionFrequency', weight: SECONDARY_SIGNAL_WEIGHT, score: 5 }
	],
	volumetria: [
		{ field: 'approximateVolume', weight: PRIMARY_SIGNAL_WEIGHT, score: 4 },
		{ field: 'peopleInvolved', weight: SECONDARY_SIGNAL_WEIGHT, score: 2 }
	],
	esforco_manual: [
		{
			field: 'estimatedMonthlyEffort',
			weight: PRIMARY_SIGNAL_WEIGHT,
			score: 3,
			isDefault: true
		},
		{ field: 'averageDuration', weight: SECONDARY_SIGNAL_WEIGHT, score: 3, isDefault: true }
	],
	impacto_cliente: [
		{ field: 'clientImpact', weight: PRIMARY_SIGNAL_WEIGHT, score: 3, isDefault: true },
		{ field: 'operationalImpact', weight: SECONDARY_SIGNAL_WEIGHT, score: 4 }
	],
	prazo_regulatorio: [
		{ field: 'desiredDeadline', weight: PRIMARY_SIGNAL_WEIGHT, score: 5 },
		{ field: 'mainRisks', weight: SECONDARY_SIGNAL_WEIGHT, score: 3, isDefault: true }
	],
	areas_impactadas: [
		{
			field: 'dependsOnOtherAreas',
			weight: PRIMARY_SIGNAL_WEIGHT,
			score: 3,
			isDefault: true
		},
		{ field: 'otherAreasDetail', weight: SECONDARY_SIGNAL_WEIGHT, score: 3, isDefault: true }
	],
	alinhamento_estrategico: [
		{ field: 'justification', weight: PRIMARY_SIGNAL_WEIGHT, score: 3, isDefault: true },
		{ field: 'requestType', weight: SECONDARY_SIGNAL_WEIGHT, score: 4 }
	],
	[COMPLEXITY_CRITERION_ID]: [
		{
			field: 'preliminaryComplexity',
			weight: PRIMARY_SIGNAL_WEIGHT,
			score: 3,
			isDefault: true
		},
		{ field: 'processSteps', weight: SECONDARY_SIGNAL_WEIGHT, score: 3, isDefault: true },
		{ field: 'systemsUsed', weight: SECONDARY_SIGNAL_WEIGHT, score: 3, isDefault: true }
	]
} satisfies Record<MockCriterionId, MockSuggestionSource[]>;

function formatMockNameList(names: string[]): string {
	if (names.length === 0) return '';
	if (names.length === 1) return names[0] ?? '';
	if (names.length === 2) return `${names[0]} e ${names[1]}`;
	return `${names.slice(0, -1).join(', ')} e ${names.at(-1)}`;
}

function formatMockCriterionNotes(criteria: PrioritizationSuggestionCriterion[]): string {
	return formatMockNameList(
		criteria.map((criterion) => `${criterion.name} (nota ${criterion.note})`)
	);
}

// Espelha a justificativa natural do backend para o modo mock de DEV.
function buildJustification(
	criteria: PrioritizationSuggestionCriterion[],
	score: number,
	classification: PrioritizationLevel
): string {
	const scoreLabel = Number.isInteger(score) ? String(score) : score.toFixed(1).replace('.', ',');
	const sentences = [`A prioridade sugerida é ${classification} (${scoreLabel} de 50).`];

	const drivers = criteria
		.map((criterion, order) => ({ criterion, order }))
		.sort(
			(left, right) =>
				right.criterion.note * right.criterion.weight -
					left.criterion.note * left.criterion.weight ||
				right.criterion.note - left.criterion.note ||
				left.order - right.order
		)
		.map(({ criterion }) => criterion)
		.filter((criterion) => criterion.note >= 4)
		.slice(0, 3);
	if (drivers.length > 0) {
		sentences.push(
			`Os critérios que mais contribuíram foram ${formatMockCriterionNotes(drivers)}.`
		);
	}

	const lower = criteria
		.map((criterion, order) => ({ criterion, order }))
		.sort(
			(left, right) =>
				left.criterion.note - right.criterion.note ||
				right.criterion.weight - left.criterion.weight ||
				left.order - right.order
		)
		.map(({ criterion }) => criterion)
		.filter((criterion) => criterion.note <= 2)
		.slice(0, 2);
	if (lower.length > 0) {
		sentences.push(
			`Já ${formatMockCriterionNotes(lower)} ${lower.length === 1 ? 'reduziu' : 'reduziram'} a pontuação.`
		);
	}

	const defaults = criteria.filter((criterion) => criterion.isDefault);
	if (defaults.length > 0) {
		const names = formatMockNameList(defaults.slice(0, 4).map((criterion) => criterion.name));
		sentences.push(
			`Sem sinais suficientes, ${names} ${defaults.length === 1 ? 'ficou' : 'ficaram'} com a nota neutra 3.`
		);
	}

	if (drivers.length === 0 && lower.length === 0 && defaults.length === 0) {
		sentences.push('Os critérios ficaram com notas intermediárias, próximas do ponto neutro.');
	}

	return sentences.join(' ');
}

function buildSuggestionSource(source: MockSuggestionSource): PrioritizationSuggestionSource {
	return {
		field: source.field,
		weight: source.weight,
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

// Conversão v1 do rascunho da Triagem: rótulo como palavra inteira no texto
// livre (baixa=1, média=3, alta=4, crítica=5); texto sem rótulo vale 3 com
// evidência; vazio/ausente é padrão 3. Espelha `convertPreliminaryComplexity`
// do backend (rules-v1).
const MOCK_COMPLEXITY_SCORES = {
	baixa: 1,
	media: 3,
	alta: 4,
	critica: 5
} as const satisfies Record<string, CriterionNote>;

type MockComplexityLabel = keyof typeof MOCK_COMPLEXITY_SCORES;

function isMockComplexityLabel(token: string): token is MockComplexityLabel {
	return token in MOCK_COMPLEXITY_SCORES;
}

function resolvePreliminaryComplexityScore(value: string | undefined): {
	score: CriterionNote;
	isDefault: boolean;
} {
	const text =
		value
			?.trim()
			.toLowerCase()
			.normalize('NFD')
			.replace(/[\u0300-\u036f]/g, '') ?? '';
	if (!text) return { score: 3, isDefault: true };

	let highest: CriterionNote | null = null;
	for (const token of text.split(/[^a-z0-9]+/)) {
		if (!isMockComplexityLabel(token)) continue;
		const score = MOCK_COMPLEXITY_SCORES[token];
		if (highest === null || score > highest) highest = score;
	}

	return { score: highest ?? 3, isDefault: false };
}

function buildSuggestion(preliminaryComplexity: string | undefined): PrioritizationSuggestion {
	const complexitySignal = resolvePreliminaryComplexityScore(preliminaryComplexity);
	const criteria = mockCriteria.map((criterion) => {
		const rules = MOCK_SUGGESTION_SOURCES[criterion.id];
		const sources = rules.map((rule) => {
			if (criterion.id === COMPLEXITY_CRITERION_ID && rule.field === 'preliminaryComplexity') {
				return buildSuggestionSource({ ...rule, ...complexitySignal });
			}

			// O mock não recebe os demais Sinais da Solicitação (etapas/sistemas);
			// por isso processSteps/systemsUsed permanecem como ausentes (padrão).
			return buildSuggestionSource(rule);
		});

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
		justification: buildJustification(criteria, score, classification),
		rulesVersion: 'rules-v1',
		criteria
	};
}

export const PRIORITIZATION_SUGGESTION_JUSTIFICATION = buildSuggestion(undefined).justification;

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
