import { apiClient } from './client';
import { MOCK_DOMAINS } from '$lib/mocks';
import type {
	EvaluatePrioritizationRequest,
	EvaluatePrioritizationResponse,
	ListCriteriaResponse,
	SuggestPrioritizationRequest,
	SuggestPrioritizationResponse
} from '$lib/types/prioritization';

const PRIORITIZATION_PATH = '/prioritization';

// GET /prioritization/criteria — lista os critérios ativos com seus pesos
// (fonte: `criteria.weight`, D-O3). Alimenta o formulário de avaliação.
export async function getPrioritizationCriteria(): Promise<ListCriteriaResponse> {
	// DEV inline no ponto de chamada garante a eliminação do mock no build (DCE).
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.prioritization) {
		const { getPrioritizationCriteriaMock } = await import('$lib/mocks/prioritization.mock');
		return getPrioritizationCriteriaMock();
	}

	return apiClient<ListCriteriaResponse>(`${PRIORITIZATION_PATH}/criteria`);
}

// PUT /prioritization/:protocol/score — envia apenas as notas por critério.
// Score e classificação são calculados pelo Backend (RN-007/RN-008) — o
// Frontend não envia score final como fonte de verdade.
export async function savePrioritization(
	protocol: string,
	payload: EvaluatePrioritizationRequest
): Promise<EvaluatePrioritizationResponse> {
	// DEV inline no ponto de chamada garante a eliminação do mock no build (DCE).
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.prioritization) {
		const { savePrioritizationMock } = await import('$lib/mocks/prioritization.mock');
		return savePrioritizationMock(protocol, payload.notes, payload.justification);
	}

	const encoded = encodeURIComponent(protocol);

	return apiClient<EvaluatePrioritizationResponse>(`${PRIORITIZATION_PATH}/${encoded}/score`, {
		method: 'PUT',
		body: JSON.stringify(payload)
	});
}

// POST /prioritization/:protocol/suggestion — calcula a sugestão sob demanda.
// A sugestão é somente leitura e não substitui o PUT de avaliação.
export async function suggestPrioritization(
	protocol: string,
	payload?: SuggestPrioritizationRequest
): Promise<SuggestPrioritizationResponse> {
	// DEV inline no ponto de chamada garante a eliminação do mock no build (DCE).
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.prioritization) {
		const { suggestPrioritizationMock } = await import('$lib/mocks/prioritization.mock');
		return suggestPrioritizationMock(protocol, payload);
	}

	const encoded = encodeURIComponent(protocol);

	return apiClient<SuggestPrioritizationResponse>(`${PRIORITIZATION_PATH}/${encoded}/suggestion`, {
		method: 'POST',
		...(payload ? { body: JSON.stringify(payload) } : {})
	});
}
