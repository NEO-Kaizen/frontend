import { apiClient } from './client';
import { MOCK_DOMAINS } from '$lib/mocks';
import type { RequestDraftPayload, RequestDraftResponse } from '$lib/types/request';

const DRAFT_PATH = '/requests/draft';

export async function getRequestDraft(fetchImpl?: typeof fetch): Promise<RequestDraftResponse> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.request) {
		const { getRequestDraftMock } = await import('$lib/mocks/request-draft.mock');
		return getRequestDraftMock();
	}

	return apiClient<RequestDraftResponse>(DRAFT_PATH, {}, fetchImpl);
}

export async function putRequestDraft(
	draft: RequestDraftPayload,
	fetchImpl?: typeof fetch
): Promise<RequestDraftResponse> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.request) {
		const { putRequestDraftMock } = await import('$lib/mocks/request-draft.mock');
		return putRequestDraftMock(draft);
	}

	return apiClient<RequestDraftResponse>(
		DRAFT_PATH,
		{
			method: 'PUT',
			body: JSON.stringify({ draft })
		},
		fetchImpl
	);
}

export async function deleteRequestDraft(fetchImpl?: typeof fetch): Promise<void> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.request) {
		const { deleteRequestDraftMock } = await import('$lib/mocks/request-draft.mock');
		return deleteRequestDraftMock();
	}

	return apiClient<void>(DRAFT_PATH, { method: 'DELETE' }, fetchImpl);
}
