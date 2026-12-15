import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
	PRIORITIZATION_CRITERIA_FIXTURE,
	PRIORITIZATION_SUGGESTION_FIXTURE
} from '$lib/mocks/prioritization-suggestion.fixture.mock';
import { ApiError } from '$lib/types/result';
import {
	MAX_JUSTIFICATION_LENGTH,
	type PrioritizationSuggestion,
	type SuggestPrioritizationResponse
} from '$lib/types/prioritization';

const api = vi.hoisted(() => ({
	getPrioritizationCriteria: vi.fn(),
	savePrioritization: vi.fn(),
	suggestPrioritization: vi.fn()
}));

vi.mock('$lib/api/prioritization.api', () => api);

import { loadPrioritizationSuggestion } from './prioritization.service';

function response(protocol = 'PRT-2026-ABCD-0001'): SuggestPrioritizationResponse {
	return { protocol, suggestion: PRIORITIZATION_SUGGESTION_FIXTURE };
}

const INVALID_SUGGESTION = {
	ok: false,
	error: { message: 'A sugestão de prioridade retornou dados inválidos.' }
};

async function loadWithSuggestion(suggestion: unknown, expectedCriteriaIds?: readonly string[]) {
	api.suggestPrioritization.mockResolvedValue({ protocol: 'PRT-2026-ABCD-0001', suggestion });
	return loadPrioritizationSuggestion('PRT-2026-ABCD-0001', undefined, expectedCriteriaIds);
}

describe('loadPrioritizationSuggestion', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('envia a complexidade preliminar aparada quando o rascunho existe', async () => {
		api.suggestPrioritization.mockResolvedValue(response());

		const result = await loadPrioritizationSuggestion(
			'PRT-2026-ABCD-0001',
			'  Complexidade informada na triagem.  '
		);

		expect(api.suggestPrioritization).toHaveBeenCalledWith('PRT-2026-ABCD-0001', {
			triageDraft: { preliminaryComplexity: 'Complexidade informada na triagem.' }
		});
		expect(result).toEqual({ ok: true, data: PRIORITIZATION_SUGGESTION_FIXTURE });
	});

	it('omite o corpo quando o rascunho está vazio', async () => {
		api.suggestPrioritization.mockResolvedValue(response());

		await loadPrioritizationSuggestion('PRT-2026-ABCD-0001', '   ');

		expect(api.suggestPrioritization).toHaveBeenCalledWith('PRT-2026-ABCD-0001', undefined);
	});

	it('recusa rascunho acima do limite sem chamar a API', async () => {
		const result = await loadPrioritizationSuggestion('PRT-2026-ABCD-0001', 'a'.repeat(4001));

		expect(api.suggestPrioritization).not.toHaveBeenCalled();
		expect(result).toMatchObject({
			ok: false,
			error: {
				message:
					'A complexidade preliminar excede o limite de 4.000 caracteres. Encurte o texto na aba Triagem e tente novamente.'
			}
		});
	});

	it('mapeia o erro de negócio da API para a interface', async () => {
		api.suggestPrioritization.mockRejectedValue(
			new ApiError(403, 'Sem custódia da triagem para sugerir prioridade.')
		);

		const result = await loadPrioritizationSuggestion('PRT-2026-ABCD-0001');

		expect(result).toEqual({
			ok: false,
			error: {
				status: 403,
				retryable: false,
				message: 'Sem custódia da triagem para sugerir prioridade.'
			}
		});
	});

	it('degrada falha inesperada para mensagem amigável', async () => {
		api.suggestPrioritization.mockRejectedValue(new Error('network'));

		const result = await loadPrioritizationSuggestion('PRT-2026-ABCD-0001');

		expect(result).toEqual({
			ok: false,
			error: {
				retryable: true,
				message: 'Não foi possível conectar ao servidor.'
			}
		});
	});

	it('recusa resposta com estrutura inválida', async () => {
		api.suggestPrioritization.mockResolvedValue({
			protocol: 'PRT-2026-ABCD-0001',
			suggestion: { ...PRIORITIZATION_SUGGESTION_FIXTURE, criteria: 'inválido' }
		});

		const result = await loadPrioritizationSuggestion('PRT-2026-ABCD-0001');

		expect(result).toEqual({
			ok: false,
			error: {
				message: 'A sugestão de prioridade retornou dados inválidos.'
			}
		});
	});

	it('recusa resposta com sinal fora do vocabulário do contrato', async () => {
		const suggestion = structuredClone(PRIORITIZATION_SUGGESTION_FIXTURE);
		// Simula um backend fora do vocabulário fechado do contrato.
		suggestion.criteria[0].sources[0].field = 'campoDesconhecido' as never;

		api.suggestPrioritization.mockResolvedValue({
			protocol: 'PRT-2026-ABCD-0001',
			suggestion
		});

		const result = await loadPrioritizationSuggestion('PRT-2026-ABCD-0001');

		expect(result).toMatchObject({
			ok: false,
			error: { message: 'A sugestão de prioridade retornou dados inválidos.' }
		});
	});

	it('recusa resposta sem Nota para um dos critérios', async () => {
		const suggestion = structuredClone(PRIORITIZATION_SUGGESTION_FIXTURE);
		delete (suggestion.notes as Partial<typeof suggestion.notes>).risco_operacional;

		api.suggestPrioritization.mockResolvedValue({
			protocol: 'PRT-2026-ABCD-0001',
			suggestion
		});

		const result = await loadPrioritizationSuggestion('PRT-2026-ABCD-0001');

		expect(result).toMatchObject({
			ok: false,
			error: { message: 'A sugestão de prioridade retornou dados inválidos.' }
		});
	});

	it('aceita a fixture válida com os 10 critérios', async () => {
		const suggestion = structuredClone(PRIORITIZATION_SUGGESTION_FIXTURE);

		const result = await loadWithSuggestion(suggestion);

		expect(result).toEqual({ ok: true, data: PRIORITIZATION_SUGGESTION_FIXTURE });
	});

	it('recusa sugestão com menos de 10 critérios', async () => {
		const suggestion = structuredClone(PRIORITIZATION_SUGGESTION_FIXTURE);
		const removed = suggestion.criteria.pop();
		if (removed) delete (suggestion.notes as Record<string, number>)[removed.id];

		const result = await loadWithSuggestion(suggestion);

		expect(result).toEqual(INVALID_SUGGESTION);
	});

	it('recusa sugestão com menos de 10 notas mesmo com 10 critérios', async () => {
		const suggestion = structuredClone(PRIORITIZATION_SUGGESTION_FIXTURE);
		delete (suggestion.notes as Partial<typeof suggestion.notes>).complexidade_estimada;

		const result = await loadWithSuggestion(suggestion);

		expect(result).toEqual(INVALID_SUGGESTION);
	});

	it('aceita sugestão cujos ids batem com os critérios ativos carregados', async () => {
		const expectedIds = PRIORITIZATION_CRITERIA_FIXTURE.map((criterion) => criterion.id);

		const result = await loadWithSuggestion(
			structuredClone(PRIORITIZATION_SUGGESTION_FIXTURE),
			expectedIds
		);

		expect(result).toEqual({ ok: true, data: PRIORITIZATION_SUGGESTION_FIXTURE });
	});

	it('recusa sugestão com critério diferente do conjunto ativo carregado', async () => {
		const expectedIds = PRIORITIZATION_CRITERIA_FIXTURE.map((criterion) => criterion.id);
		expectedIds[0] = 'criterio_divergente';

		const result = await loadWithSuggestion(
			structuredClone(PRIORITIZATION_SUGGESTION_FIXTURE),
			expectedIds
		);

		expect(result).toEqual(INVALID_SUGGESTION);
	});

	it('recusa sugestão com classificação fora das faixas RN-008', async () => {
		const suggestion = structuredClone(PRIORITIZATION_SUGGESTION_FIXTURE);
		(suggestion as { classification: string }).classification = 'Urgente';

		const result = await loadWithSuggestion(suggestion);

		expect(result).toEqual(INVALID_SUGGESTION);
	});

	it('recusa justificativa acima de 1.000 caracteres', async () => {
		const suggestion = structuredClone(PRIORITIZATION_SUGGESTION_FIXTURE);
		suggestion.justification = 'a'.repeat(MAX_JUSTIFICATION_LENGTH + 1);

		const result = await loadWithSuggestion(suggestion);

		expect(result).toEqual(INVALID_SUGGESTION);
	});

	it('aceita justificativa exatamente no limite de 1.000 caracteres', async () => {
		const suggestion = structuredClone(PRIORITIZATION_SUGGESTION_FIXTURE);
		suggestion.justification = 'a'.repeat(MAX_JUSTIFICATION_LENGTH);

		const result = await loadWithSuggestion(suggestion);

		expect(result.ok).toBe(true);
	});

	it('recusa chave extra em notes', async () => {
		const suggestion: PrioritizationSuggestion = structuredClone(PRIORITIZATION_SUGGESTION_FIXTURE);
		suggestion.notes.criterio_extra = 3;

		const result = await loadWithSuggestion(suggestion);

		expect(result).toEqual(INVALID_SUGGESTION);
	});

	it('recusa nota divergente entre criterion.note e notes[id]', async () => {
		const suggestion: PrioritizationSuggestion = structuredClone(PRIORITIZATION_SUGGESTION_FIXTURE);
		suggestion.criteria[0].note = 5;

		const result = await loadWithSuggestion(suggestion);

		expect(result).toEqual(INVALID_SUGGESTION);
	});

	it('recusa critério duplicado', async () => {
		const suggestion = structuredClone(PRIORITIZATION_SUGGESTION_FIXTURE);
		suggestion.criteria.push(structuredClone(suggestion.criteria[0]));

		const result = await loadWithSuggestion(suggestion);

		expect(result).toEqual(INVALID_SUGGESTION);
	});

	it('recusa critério sem sources', async () => {
		const suggestion = structuredClone(PRIORITIZATION_SUGGESTION_FIXTURE);
		suggestion.criteria[0].sources = [];

		const result = await loadWithSuggestion(suggestion);

		expect(result).toEqual(INVALID_SUGGESTION);
	});

	it('recusa maxScore diferente de 50', async () => {
		const suggestion = structuredClone(PRIORITIZATION_SUGGESTION_FIXTURE);
		suggestion.maxScore = 40;

		const result = await loadWithSuggestion(suggestion);

		expect(result).toEqual(INVALID_SUGGESTION);
	});

	it('recusa peso negativo no critério', async () => {
		const suggestion = structuredClone(PRIORITIZATION_SUGGESTION_FIXTURE);
		suggestion.criteria[0].weight = -1;

		const result = await loadWithSuggestion(suggestion);

		expect(result).toEqual(INVALID_SUGGESTION);
	});

	it('recusa peso negativo na source', async () => {
		const suggestion = structuredClone(PRIORITIZATION_SUGGESTION_FIXTURE);
		suggestion.criteria[0].sources[0].weight = -1;

		const result = await loadWithSuggestion(suggestion);

		expect(result).toEqual(INVALID_SUGGESTION);
	});

	it('recusa id de critério vazio ou só com espaços', async () => {
		const suggestion = structuredClone(PRIORITIZATION_SUGGESTION_FIXTURE);
		suggestion.criteria[0].id = '   ';

		const result = await loadWithSuggestion(suggestion);

		expect(result).toEqual(INVALID_SUGGESTION);
	});

	it('recusa nome de critério vazio ou só com espaços', async () => {
		const suggestion = structuredClone(PRIORITIZATION_SUGGESTION_FIXTURE);
		suggestion.criteria[0].name = '   ';

		const result = await loadWithSuggestion(suggestion);

		expect(result).toEqual(INVALID_SUGGESTION);
	});

	it('recusa rulesVersion vazia ou só com espaços', async () => {
		const suggestion = structuredClone(PRIORITIZATION_SUGGESTION_FIXTURE);
		suggestion.rulesVersion = '   ';

		const result = await loadWithSuggestion(suggestion);

		expect(result).toEqual(INVALID_SUGGESTION);
	});

	it('recusa envelope com protocol divergente do solicitado', async () => {
		api.suggestPrioritization.mockResolvedValue({
			protocol: 'PRT-2026-OUTRO-0002',
			suggestion: structuredClone(PRIORITIZATION_SUGGESTION_FIXTURE)
		});

		const result = await loadPrioritizationSuggestion('PRT-2026-ABCD-0001');

		expect(result).toEqual(INVALID_SUGGESTION);
	});
});
