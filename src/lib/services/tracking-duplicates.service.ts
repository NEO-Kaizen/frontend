import { getTrackingDuplicates } from '$lib/api/duplicate.api';
import type { DuplicateAlertItem } from '$lib/types/duplicate';
import type { RequesterIdentity } from '$lib/types/requester-tracking';
import { parseDuplicateCheckResponse } from './duplicate.rules';

const MAX_RELATED_REQUESTS = 3;

// A seção é informativa e o contrato é "ocultar em vazio/erro": por isso o
// service achata tudo em [] (sem Result) e nunca gera toast. A API já reutiliza
// o transporte com cookie (sessão) ou X-Requester-Identity (público).
//
// Só a confiança alta renderiza; `none`, `medium` inesperado, resposta fora do
// contrato ou erro resultam em lista vazia.
export async function getRelatedTrackingRequests(
	protocol: string,
	identity: RequesterIdentity | null
): Promise<DuplicateAlertItem[]> {
	try {
		const response = await getTrackingDuplicates(protocol, identity);
		const parsed = parseDuplicateCheckResponse(response);

		if (!parsed || parsed.confidence !== 'high') return [];

		return parsed.items.slice(0, MAX_RELATED_REQUESTS);
	} catch {
		return [];
	}
}
