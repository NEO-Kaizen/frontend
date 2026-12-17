import {
	getPrioritizationCriteria,
	savePrioritization,
	suggestPrioritization
} from '$lib/api/prioritization.api';
import { ApiError, type Result } from '$lib/types/result';
import { toApiFailure } from '$lib/utils/api-error';
import { MAX_PRELIMINARY_COMPLEXITY_LENGTH } from '$lib/types/triage';
import { isRecord } from '$lib/utils/validations';
import {
	MAX_JUSTIFICATION_LENGTH,
	MAX_NOTE,
	MIN_NOTE,
	isPrioritizationLevel,
	PRIORITIZATION_SIGNAL_FIELDS,
	type CriterionNote,
	type CriterionNotes,
	type PrioritizationCriterion,
	type PrioritizationResult,
	type PrioritizationSignalField,
	type PrioritizationSuggestion,
	type PrioritizationSuggestionCriterion,
	type PrioritizationSuggestionSource,
	type SuggestPrioritizationRequest
} from '$lib/types/prioritization';

// Contrato #321 (v1): exatamente 10 critérios × nota máxima 5.
const EXPECTED_CRITERIA_COUNT_V1 = 10;
const EXPECTED_MAX_SCORE_V1 = 50;

type SavePrioritizationError = {
	status?: number;
	message: string;
	missingCriterionIds?: string[];
};

type SavePrioritizationResult =
	{ ok: true; data: PrioritizationResult } | { ok: false; error: SavePrioritizationError };

type ValidationResult =
	{ ok: true } | { ok: false; error: { message: string; missingCriterionIds: string[] } };

// Carrega os critérios oficiais ativos (GET /prioritization/criteria).
// As notas já salvas para reavaliação vêm no /requests/:protocol/internal
// (contrato aprovado) e são repassadas ao componente via prop.
export async function loadPrioritizationCriteria(): Promise<Result<PrioritizationCriterion[]>> {
	try {
		const data = await getPrioritizationCriteria();
		const criteria = data.criteria.map(({ id, name, weight }) => ({ id, name, weight }));
		return { ok: true, data: criteria };
	} catch (error) {
		if (error instanceof ApiError) {
			return { ok: false, error: { status: error.status, message: error.message } };
		}
		return { ok: false, error: { message: 'Não foi possível conectar ao servidor.' } };
	}
}

function buildValidationMessage(criteria: PrioritizationCriterion[], missingIds: string[]): string {
	const missingNames = missingIds
		.map((id) => criteria.find((criterion) => criterion.id === id)?.name ?? id)
		.filter(Boolean);

	if (missingNames.length === 0) {
		return 'Preencha todos os critérios com uma nota de 1 a 5 antes de salvar.';
	}

	if (missingNames.length === criteria.length) {
		return `Preencha todos os ${criteria.length} critérios com nota de 1 a 5 antes de salvar.`;
	}

	return `Faltam ${missingNames.length} critério(s): ${missingNames.join(', ')} — selecione nota de 1 a 5.`;
}

function validateNotes(
	criteria: PrioritizationCriterion[],
	notes: CriterionNotes
): ValidationResult {
	const missingCriterionIds = criteria
		.filter((criterion) => {
			const note = notes[criterion.id];
			return note === undefined || note < MIN_NOTE || note > MAX_NOTE;
		})
		.map((criterion) => criterion.id);

	if (missingCriterionIds.length > 0) {
		return {
			ok: false,
			error: {
				message: buildValidationMessage(criteria, missingCriterionIds),
				missingCriterionIds
			}
		};
	}

	return { ok: true };
}

function isFiniteNumber(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value);
}

function isNonBlankString(value: unknown): value is string {
	return typeof value === 'string' && value.trim().length > 0;
}

function isNonNegativeFiniteNumber(value: unknown): value is number {
	return isFiniteNumber(value) && value >= 0;
}

function isSuggestionNote(value: unknown): value is CriterionNote {
	return (
		typeof value === 'number' && Number.isInteger(value) && value >= MIN_NOTE && value <= MAX_NOTE
	);
}

function isSignalField(value: unknown): value is PrioritizationSignalField {
	return (
		typeof value === 'string' && (PRIORITIZATION_SIGNAL_FIELDS as readonly string[]).includes(value)
	);
}

function isSuggestionSource(value: unknown): value is PrioritizationSuggestionSource {
	return (
		isRecord(value) &&
		isSignalField(value.field) &&
		isNonNegativeFiniteNumber(value.weight) &&
		isSuggestionNote(value.score) &&
		typeof value.isDefault === 'boolean'
	);
}

function isSuggestionCriterion(value: unknown): value is PrioritizationSuggestionCriterion {
	return (
		isRecord(value) &&
		isNonBlankString(value.id) &&
		isNonBlankString(value.name) &&
		isNonNegativeFiniteNumber(value.weight) &&
		isSuggestionNote(value.note) &&
		typeof value.isDefault === 'boolean' &&
		Array.isArray(value.sources) &&
		value.sources.length >= 1 &&
		value.sources.every(isSuggestionSource)
	);
}

function isPrioritizationSuggestion(
	value: unknown,
	expectedCriteriaIds?: readonly string[]
): value is PrioritizationSuggestion {
	if (!isRecord(value) || !isRecord(value.notes)) return false;
	if (!Object.values(value.notes).every(isSuggestionNote)) return false;
	if (!isFiniteNumber(value.score) || !isFiniteNumber(value.maxScore)) return false;
	if (value.maxScore !== EXPECTED_MAX_SCORE_V1) return false;
	if (value.score < 0 || value.score > value.maxScore) return false;
	if (!isPrioritizationLevel(value.classification)) return false;
	if (
		typeof value.justification !== 'string' ||
		value.justification.length > MAX_JUSTIFICATION_LENGTH ||
		!isNonBlankString(value.rulesVersion)
	) {
		return false;
	}
	if (!Array.isArray(value.criteria) || value.criteria.length !== EXPECTED_CRITERIA_COUNT_V1) {
		return false;
	}

	const criteria: PrioritizationSuggestionCriterion[] = [];
	for (const criterion of value.criteria) {
		if (!isSuggestionCriterion(criterion)) return false;
		criteria.push(criterion);
	}

	const notes = value.notes;
	const criterionIds = criteria.map((criterion) => criterion.id);
	const criterionIdSet = new Set(criterionIds);

	// Contrato v1: exatamente 10 critérios únicos e correspondência exata
	// notes × criteria (nenhuma chave extra, nenhuma faltante).
	if (criterionIdSet.size !== EXPECTED_CRITERIA_COUNT_V1) return false;
	if (Object.keys(notes).length !== criterionIdSet.size) return false;
	if (Object.keys(notes).some((id) => !criterionIdSet.has(id))) return false;

	// Quando os critérios ativos já foram carregados, a sugestão precisa usar
	// exatamente os mesmos ids: aceitar notas de outro conjunto faria o PUT falhar.
	if (expectedCriteriaIds) {
		const expectedIdSet = new Set(expectedCriteriaIds);
		if (
			expectedIdSet.size !== criterionIdSet.size ||
			criterionIds.some((id) => !expectedIdSet.has(id))
		) {
			return false;
		}
	}

	// A nota exibida por critério precisa ser a nota aplicada ao aceitar.
	for (const criterion of criteria) {
		if (criterion.note !== notes[criterion.id]) return false;
	}

	return true;
}

// POST /prioritization/:protocol/suggestion — sugestão automática e
// não vinculativa. O rascunho da Triagem é opcional: só entra no corpo quando
// há complexidade preliminar e nunca é fonte de verdade do score. Quem chama
// (Calculadora via flow) lê o rascunho atual no clique de "Sugerir prioridade".
export async function loadPrioritizationSuggestion(
	protocol: string,
	preliminaryComplexity?: string,
	expectedCriteriaIds?: readonly string[]
): Promise<Result<PrioritizationSuggestion>> {
	const trimmedComplexity = preliminaryComplexity?.trim() ?? '';

	if (trimmedComplexity.length > MAX_PRELIMINARY_COMPLEXITY_LENGTH) {
		return {
			ok: false,
			error: {
				message: `A complexidade preliminar excede o limite de ${MAX_PRELIMINARY_COMPLEXITY_LENGTH.toLocaleString('pt-BR')} caracteres. Encurte o texto na aba Triagem e tente novamente.`
			}
		};
	}

	const payload: SuggestPrioritizationRequest | undefined = trimmedComplexity
		? { triageDraft: { preliminaryComplexity: trimmedComplexity } }
		: undefined;

	try {
		const data: unknown = await suggestPrioritization(protocol, payload);
		const suggestion = isRecord(data) ? data.suggestion : undefined;

		if (
			!isRecord(data) ||
			data.protocol !== protocol ||
			!isPrioritizationSuggestion(suggestion, expectedCriteriaIds)
		) {
			return {
				ok: false,
				error: {
					message: 'A sugestão de prioridade retornou dados inválidos.'
				}
			};
		}

		return { ok: true, data: suggestion };
	} catch (error) {
		return toApiFailure<PrioritizationSuggestion>(error);
	}
}

export async function submitPrioritization(
	protocol: string,
	criteria: PrioritizationCriterion[],
	notes: CriterionNotes,
	justification?: string
): Promise<SavePrioritizationResult> {
	const validation = validateNotes(criteria, notes);
	if (!validation.ok) {
		return {
			ok: false,
			error: {
				message: validation.error.message,
				missingCriterionIds: validation.error.missingCriterionIds
			}
		};
	}

	try {
		// Campo opcional: só-espaços vira ausência e some do JSON.
		const trimmed = justification?.trim();
		const data = await savePrioritization(protocol, {
			notes,
			justification: trimmed ? trimmed : undefined
		});

		const result: PrioritizationResult = {
			score: data.score,
			maxScore: criteria.length * MAX_NOTE,
			level: data.classification
		};

		return { ok: true, data: result };
	} catch (error) {
		if (error instanceof ApiError) {
			return { ok: false, error: { status: error.status, message: error.message } };
		}
		return { ok: false, error: { message: 'Não foi possível conectar ao servidor.' } };
	}
}
