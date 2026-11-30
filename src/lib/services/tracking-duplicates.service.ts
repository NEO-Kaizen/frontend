import { getTrackingDuplicates } from '$lib/api/duplicate.api';
import type { DuplicateAlertItem } from '$lib/types/duplicate';
import type { RequesterIdentity } from '$lib/types/requester-tracking';

const MAX_RELATED_REQUESTS = 5;
const PUBLIC_PERIOD_PATTERN = /^\d{4}-Q[1-4]$/;

// Guard + pick em um único passo: o objeto devolvido tem exatamente as seis
// chaves públicas do contrato. Qualquer chave extra da API é descartada aqui.
function toPublicItem(value: unknown): DuplicateAlertItem | null {
	if (typeof value !== 'object' || value === null) return null;

	const item = value as Record<string, unknown>;
	if (
		typeof item.publicId !== 'string' ||
		typeof item.title !== 'string' ||
		typeof item.summary !== 'string' ||
		typeof item.category !== 'string' ||
		typeof item.status !== 'string' ||
		typeof item.period !== 'string' ||
		!PUBLIC_PERIOD_PATTERN.test(item.period)
	) {
		return null;
	}

	return {
		publicId: item.publicId,
		title: item.title,
		summary: item.summary,
		category: item.category,
		status: item.status,
		period: item.period
	};
}

// A seção é informativa e o contrato é "ocultar em vazio/erro": por isso o
// service achata ambos em [] (sem Result) e nunca gera toast. A API já reutiliza
// o transporte com cookie (sessão) ou X-Requester-Identity (público).
export async function getRelatedTrackingRequests(
	protocol: string,
	identity: RequesterIdentity | null
): Promise<DuplicateAlertItem[]> {
	try {
		const response = await getTrackingDuplicates(protocol, identity);
		if (!Array.isArray(response.items)) return [];

		return response.items
			.map(toPublicItem)
			.filter((item): item is DuplicateAlertItem => item !== null)
			.slice(0, MAX_RELATED_REQUESTS);
	} catch {
		return [];
	}
}
