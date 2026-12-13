import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PRIORITIZATION_SUGGESTION_FIXTURE } from '$lib/mocks/prioritization-suggestion.fixture.mock';
import { ApiError } from '$lib/types/result';
import type { SuggestPrioritizationResponse } from '$lib/types/prioritization';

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
				message: 'A complexidade preliminar excede o limite de 4.000 caracteres.'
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
});
