export type CriterionNote = 1 | 2 | 3 | 4 | 5;

export const MIN_NOTE: CriterionNote = 1;
export const MAX_NOTE: CriterionNote = 5;

// Limite do campo de justificativa do PUT de avaliação (RF30/spec #321):
// o texto fixo completo da sugestão precisa caber.
export const MAX_JUSTIFICATION_LENGTH = 1000;

// Critério de priorização (tabela `criteria`).
export interface PrioritizationCriterion {
	id: string; // chave oficial snake_case (D-O1)
	name: string;
	weight: number; // fonte única de pesos — D-O3 (Backend nunca lê peso do Frontend)
}

// Nota por critério (chave = id do critério). O backend é a validação
// definitiva; o score final nunca é enviado pelo frontend como fonte de verdade.
export type CriterionNotes = Partial<Record<string, CriterionNote>>;

// Faixas RN-008 na ordem crescente: fonte única para validação de resposta e
// rascunho persistido, evitando reenumerar os literais em cada service.
export const PRIORITIZATION_LEVELS = ['Baixa', 'Média', 'Alta', 'Crítica'] as const;

export type PrioritizationLevel = (typeof PRIORITIZATION_LEVELS)[number];

export function isPrioritizationLevel(value: unknown): value is PrioritizationLevel {
	return typeof value === 'string' && (PRIORITIZATION_LEVELS as readonly string[]).includes(value);
}

export interface PrioritizationResult {
	score: number;
	maxScore: number;
	level: PrioritizationLevel;
}

// ---- Contrato Backend (docs/issue-51.md / priorização) ----

// GET /prioritization/criteria — item de lista
export interface CriterionResponse {
	id: string;
	name: string;
	weight: number;
}

// GET /prioritization/criteria — envelope de resposta
export interface ListCriteriaResponse {
	criteria: CriterionResponse[];
}

// PUT /prioritization/:protocol/score — corpo da requisição
export interface EvaluatePrioritizationRequest {
	notes: CriterionNotes;
	justification?: string;
}

// PUT /prioritization/:protocol/score — resposta (cálculo no servidor, RN-007/RN-008)
export interface EvaluatePrioritizationResponse {
	protocol: string;
	score: number; // 10..50, 1 casa decimal
	classification: PrioritizationLevel;
	calculatedAt: string;
	calculatedBy: number;
}

// ---- Sugestão de prioridade (RF30, contrato backend#321) ----

// Vocabulário fechado dos Sinais de priorização (espelha `SignalField` do
// DTO do backend). A lista também é usada na validação runtime da resposta.
export const PRIORITIZATION_SIGNAL_FIELDS = [
	'operationalImpact',
	'perceivedCriticality',
	'hasManualControls',
	'desiredDeadline',
	'executionFrequency',
	'approximateVolume',
	'peopleInvolved',
	'estimatedMonthlyEffort',
	'averageDuration',
	'dependsOnOtherAreas',
	'requestType',
	'clientImpact',
	'mainRisks',
	'otherAreasDetail',
	'justification',
	'preliminaryComplexity',
	'processSteps',
	'systemsUsed'
] as const;

export type PrioritizationSignalField = (typeof PRIORITIZATION_SIGNAL_FIELDS)[number];

// Mapa completo Critério → Nota devolvido pela sugestão. Diferente do
// rascunho (`CriterionNotes`), a resposta do contrato cobre todos os critérios.
export type PrioritizationSuggestionNotes = Record<string, CriterionNote>;

// Sinal de priorização usado como evidência da Nota sugerida. `score` é a
// conversão do sinal para a escala 1..5; `isDefault` marca ausência de
// evidência (Nota neutra 3).
export interface PrioritizationSuggestionSource {
	field: PrioritizationSignalField;
	weight: number;
	score: CriterionNote;
	isDefault: boolean;
}

export interface PrioritizationSuggestionCriterion {
	id: string;
	name: string;
	weight: number;
	note: CriterionNote;
	isDefault: boolean;
	sources: PrioritizationSuggestionSource[];
}

export interface PrioritizationSuggestion {
	notes: PrioritizationSuggestionNotes;
	score: number;
	maxScore: number;
	classification: PrioritizationLevel;
	justification: string;
	rulesVersion: string;
	criteria: PrioritizationSuggestionCriterion[];
}

// Estado atual da avaliação na Calculadora, usado pelo painel da sugestão para
// decidir se é preciso confirmar antes de substituir notas/justificativa.
export interface PrioritizationExistingEvaluation {
	notes: CriterionNotes;
	justification: string;
	hasSavedEvaluation: boolean;
}

// POST /prioritization/:protocol/suggestion — corpo opcional e estrito.
// O rascunho só é enviado quando há complexidade preliminar preenchida.
export interface SuggestPrioritizationRequest {
	triageDraft?: {
		preliminaryComplexity: string;
	};
}

export interface SuggestPrioritizationResponse {
	protocol: string;
	suggestion: PrioritizationSuggestion;
}
