import { getTrackingDuplicates } from '$lib/api/duplicate.api';
import type { DuplicateAlertItem } from '$lib/types/duplicate';
import type { RequesterIdentity } from '$lib/types/requester-tracking';

const MAX_RELATED_REQUESTS = 5;

function isPublicItem(value: unknown): value is DuplicateAlertItem {
	if (typeof value !== 'object' || value === null) return false;
	const item = value as Record<string, unknown>;
	return (
		typeof item.publicId === 'string' &&
		typeof item.title === 'string' &&
		typeof item.summary === 'string' &&
		typeof item.category === 'string' &&
		typeof item.status === 'string' &&
		typeof item.period === 'string' &&
		/^\d{4}-Q[1-4]$/.test(item.period)
	);
}

// A seção é informativa. Erro, resposta inválida ou lista vazia nunca
// bloqueiam o Acompanhamento nem geram toast. A API já reutiliza o transporte
// com cookie (sessão) ou X-Requester-Identity (público).
export async function getRelatedTrackingRequests(
	protocol: string,
	identity: RequesterIdentity | null
): Promise<DuplicateAlertItem[]> {
	try {
		const response = await getTrackingDuplicates(protocol, identity);
		if (!Array.isArray(response.items)) return [];

		return response.items
			.filter(isPublicItem)
			.slice(0, MAX_RELATED_REQUESTS)
			.map(({ publicId, title, summary, category, status, period }) => ({
				publicId,
				title,
				summary,
				category,
				status,
				period
			}));
	} catch {
		return [];
	}
}
