import type { RequestDraftPayload, RequestDraftResponse } from '$lib/types/request';
import { ApiError } from '$lib/types/result';
import { getMockSessionUser } from './auth.mock';

// Espelha GET/PUT/DELETE /requests/draft: um rascunho por usuário e identidade
// reescrita a partir da conta. O store vive em memória e não é compartilhado
// entre SSR e cliente — em dev, a retomada entre reloads usa o cache local.
const REQUEST_DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface StoredRequestDraft {
	draft: RequestDraftPayload;
	updatedAt: number;
}

const draftsByUser = new Map<string, StoredRequestDraft>();

function currentUserId(): string | null {
	return getMockSessionUser()?.id ?? null;
}

export function getRequestDraftMock(now: number = Date.now()): RequestDraftResponse {
	const userId = currentUserId();
	if (!userId) return { draft: null, updatedAt: null };

	const stored = draftsByUser.get(userId);
	if (!stored) return { draft: null, updatedAt: null };

	if (stored.updatedAt < now - REQUEST_DRAFT_TTL_MS) {
		draftsByUser.delete(userId);
		return { draft: null, updatedAt: null };
	}

	return {
		draft: structuredClone(stored.draft),
		updatedAt: new Date(stored.updatedAt).toISOString()
	};
}

export function putRequestDraftMock(
	draft: RequestDraftPayload,
	now: number = Date.now()
): RequestDraftResponse {
	const user = getMockSessionUser();
	if (!user) throw new ApiError(401, 'Sessão inválida.');

	const sanitized: RequestDraftPayload = {
		...structuredClone(draft),
		identification: {
			...structuredClone(draft.identification),
			fullName: user.name,
			corporateEmail: user.email
		}
	};

	draftsByUser.set(user.id, { draft: sanitized, updatedAt: now });

	return {
		draft: structuredClone(sanitized),
		updatedAt: new Date(now).toISOString()
	};
}

export function deleteRequestDraftMock(): void {
	const userId = currentUserId();
	if (!userId) throw new ApiError(401, 'Sessão inválida.');

	draftsByUser.delete(userId);
}
