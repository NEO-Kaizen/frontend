import { apiClient, apiFetch, requesterIdentityHeaders } from './client';
import type {
	ConversationReadResponse,
	ConversationReferenceRequest,
	ConversationResponse,
	ConversationStateResponse,
	CreateConversationMessageRequest,
	UpdateConversationMessageRequest
} from '$lib/types/conversation';
import type { RequesterIdentity } from '$lib/types/requester-tracking';

const REQUESTS_PATH = '/requests';

function conversationPath(protocol: string, suffix = ''): string {
	return `${REQUESTS_PATH}/${encodeURIComponent(protocol)}/conversation${suffix}`;
}

export interface GetConversationOptions {
	identity?: RequesterIdentity | null;
	cursor?: string | null;
	after?: string | null;
	limit?: number;
	fetchImpl?: typeof fetch;
}

// GET /requests/:protocol/conversation — sessão interna ou identidade pública.
export async function getConversation(
	protocol: string,
	options: GetConversationOptions = {}
): Promise<ConversationResponse> {
	const params = new URLSearchParams();

	if (options.cursor) params.set('cursor', options.cursor);
	if (options.after) params.set('after', options.after);
	if (options.limit !== undefined) params.set('limit', String(options.limit));

	const query = params.size > 0 ? `?${params.toString()}` : '';

	return apiClient<ConversationResponse>(
		`${conversationPath(protocol)}${query}`,
		{ headers: requesterIdentityHeaders(options.identity) },
		options.fetchImpl
	);
}

export async function markConversationRead(
	protocol: string,
	lastMessageId: string,
	fetchImpl?: typeof fetch
): Promise<ConversationReadResponse> {
	return apiClient<ConversationReadResponse>(
		conversationPath(protocol, '/read'),
		{
			method: 'PUT',
			body: JSON.stringify({ lastMessageId })
		},
		fetchImpl
	);
}

export async function updateConversationResponse(
	protocol: string,
	unlocked: boolean,
	fetchImpl?: typeof fetch
): Promise<ConversationStateResponse> {
	return apiClient<ConversationStateResponse>(
		conversationPath(protocol, '/response'),
		{
			method: 'PATCH',
			body: JSON.stringify({ unlocked })
		},
		fetchImpl
	);
}

function buildMessageFormData(
	content: string,
	references: ConversationReferenceRequest[],
	attachments: readonly File[]
): FormData {
	const formData = new FormData();

	if (content.length > 0) formData.append('content', content);
	if (references.length > 0) formData.append('references', JSON.stringify(references));
	for (const file of attachments) formData.append('attachments', file, file.name);

	return formData;
}

export async function createConversationMessage(
	protocol: string,
	payload: CreateConversationMessageRequest,
	identity?: RequesterIdentity | null,
	attachments: readonly File[] = [],
	fetchImpl?: typeof fetch
): Promise<import('$lib/types/conversation').ConversationMessage> {
	const path = conversationPath(protocol, '/messages');

	if (attachments.length > 0) {
		return apiClient(
			path,
			{
				method: 'POST',
				body: buildMessageFormData(
					payload.content?.trim() ?? '',
					payload.references ?? [],
					attachments
				),
				headers: requesterIdentityHeaders(identity)
			},
			fetchImpl
		);
	}

	return apiClient(
		path,
		{
			method: 'POST',
			body: JSON.stringify(payload),
			headers: requesterIdentityHeaders(identity)
		},
		fetchImpl
	);
}

export async function updateConversationMessage(
	protocol: string,
	messageId: string,
	payload: UpdateConversationMessageRequest,
	attachments: readonly File[] = [],
	fetchImpl?: typeof fetch
): Promise<import('$lib/types/conversation').ConversationMessage> {
	const path = conversationPath(protocol, `/messages/${encodeURIComponent(messageId)}`);
	const hasFiles = attachments.length > 0;
	const hasRemovals = (payload.removeAttachmentIds?.length ?? 0) > 0;

	if (hasFiles || hasRemovals) {
		const formData = new FormData();

		if (payload.content !== undefined) formData.append('content', payload.content);
		if (payload.references !== undefined)
			formData.append('references', JSON.stringify(payload.references));
		if (payload.removeAttachmentIds !== undefined)
			formData.append('removeAttachmentIds', JSON.stringify(payload.removeAttachmentIds));
		for (const file of attachments) formData.append('attachments', file, file.name);

		return apiClient(path, { method: 'PATCH', body: formData }, fetchImpl);
	}

	return apiClient(
		path,
		{
			method: 'PATCH',
			body: JSON.stringify(payload)
		},
		fetchImpl
	);
}

export async function deleteConversationMessage(
	protocol: string,
	messageId: string,
	fetchImpl?: typeof fetch
): Promise<import('$lib/types/conversation').ConversationMessage> {
	return apiClient(
		conversationPath(protocol, `/messages/${encodeURIComponent(messageId)}`),
		{ method: 'DELETE' },
		fetchImpl
	);
}

// Binário do anexo. O cookie da sessão vai no `credentials: include`; o
// anônimo usa `X-Requester-Identity`. A UI transforma em Blob URL para
// preservar o nome original e não expor a URL em outra aba.
export async function downloadConversationAttachment(
	protocol: string,
	downloadUrl: string,
	identity?: RequesterIdentity | null,
	fetchImpl?: typeof fetch
): Promise<Response> {
	const path = downloadUrl.startsWith('/requests/')
		? downloadUrl
		: conversationPath(protocol, `/attachments/${encodeURIComponent(downloadUrl)}`);

	return apiFetch(path, { headers: requesterIdentityHeaders(identity) }, fetchImpl);
}
