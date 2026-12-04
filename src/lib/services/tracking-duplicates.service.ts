import { getTrackingDuplicates } from '$lib/api/duplicate.api';
import type { DuplicateAlertItem } from '$lib/types/duplicate';
import type { RequesterIdentity } from '$lib/types/requester-tracking';
import { parseDuplicateItems } from './duplicate.rules';

const MAX_RELATED_REQUESTS = 5;

// A seção é informativa e o contrato é "ocultar em vazio/erro": por isso o
// service achata ambos em [] (sem Result) e nunca gera toast. A API já reutiliza
// o transporte com cookie (sessão) ou X-Requester-Identity (público).
//
// Diferente do alerta da Demanda (fail-closed), aqui os itens válidos são
// aproveitados e apenas os inválidos são descartados.
export async function getRelatedTrackingRequests(
	protocol: string,
	identity: RequesterIdentity | null
): Promise<DuplicateAlertItem[]> {
	try {
		const response = await getTrackingDuplicates(protocol, identity);
		const { items } = parseDuplicateItems(response.items);

		return items.slice(0, MAX_RELATED_REQUESTS);
	} catch {
		return [];
	}
}
