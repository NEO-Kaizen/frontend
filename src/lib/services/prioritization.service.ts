import {
	getPrioritizationCriteria,
	savePrioritization,
	suggestPrioritization
} from '$lib/api/prioritization.api';
import { ApiError, type Result } from '$lib/types/result';
import { toApiFailure } from '$lib/utils/api-error';
import {
	MAX_NOTE,
	MIN_NOTE,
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

const MAX_PRELIMINARY_COMPLEXITY_LENGTH = 4000;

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

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value);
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
		isFiniteNumber(value.weight) &&
		isSuggestionNote(value.score) &&
		typeof value.isDefault === 'boolean'
	);
}

function isSuggestionCriterion(value: unknown): value is PrioritizationSuggestionCriterion {
	return (
		isRecord(value) &&
		typeof value.id === 'string' &&
		typeof value.name === 'string' &&
		isFiniteNumber(value.weight) &&
		isSuggestionNote(value.note) &&
		typeof value.isDefault === 'boolean' &&
		Array.isArray(value.sources) &&
		value.sources.every(isSuggestionSource)
	);
}

function isPrioritizationSuggestion(value: unknown): value is PrioritizationSuggestion {
	if (!isRecord(value) || !isRecord(value.notes)) return false;
	if (!Object.values(value.notes).every(isSuggestionNote)) return false;
	if (!isFiniteNumber(value.score) || !isFiniteNumber(value.maxScore)) return false;
	if (value.maxScore <= 0 || value.score < 0 || value.score > value.maxScore) return false;
	if (
		value.classification !== 'Baixa' &&
		value.classification !== 'Média' &&
		value.classification !== 'Alta' &&
		value.classification !== 'Crítica'
	) {
		return false;
	}
	if (typeof value.justification !== 'string' || typeof value.rulesVersion !== 'string') {
		return false;
	}
	if (!Array.isArray(value.criteria) || value.criteria.length === 0) return false;

	const notes = value.notes;
	for (const criterion of value.criteria) {
		if (!isSuggestionCriterion(criterion)) return false;
		if (!isSuggestionNote(notes[criterion.id])) return false;
	}

	return true;
}

// POST /prioritization/:protocol/suggestion — sugestão automática e
// não vinculativa. O rascunho da Triagem é opcional: só entra no corpo quando
// há complexidade preliminar e nunca é fonte de verdade do score. A UI do F1
// não o envia; a integração com o rascunho fica no F2 (#389).
export async function loadPrioritizationSuggestion(
	protocol: string,
	preliminaryComplexity?: string
): Promise<Result<PrioritizationSuggestion>> {
	const trimmedComplexity = preliminaryComplexity?.trim() ?? '';

	if (trimmedComplexity.length > MAX_PRELIMINARY_COMPLEXITY_LENGTH) {
		return {
			ok: false,
			error: {
				message: 'A complexidade preliminar excede o limite de 4.000 caracteres.'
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
			typeof data.protocol !== 'string' ||
			!isPrioritizationSuggestion(suggestion)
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
