import {
	createConversationMessage as createConversationMessageApi,
	deleteConversationMessage as deleteConversationMessageApi,
	downloadConversationAttachment as downloadConversationAttachmentApi,
	getConversation as getConversationApi,
	markConversationRead as markConversationReadApi,
	updateConversationMessage as updateConversationMessageApi,
	updateConversationResponse as updateConversationResponseApi,
	type GetConversationOptions
} from '$lib/api/conversation.api';
import {
	CONVERSATION_EDIT_WINDOW_MS,
	CONVERSATION_MAX_MESSAGE_LENGTH,
	CONVERSATION_MAX_REFERENCES,
	ConversationContractError,
	type ConversationMessage,
	type ConversationReceipt,
	type ConversationReference,
	type ConversationReferenceRequest,
	type ConversationResponse,
	type ConversationState,
	type ConversationUnread,
	type CreateConversationMessageRequest,
	type UpdateConversationMessageRequest,
	parseConversationResponse
} from '$lib/types/conversation';
import type { RequesterIdentity } from '$lib/types/requester-tracking';
import { ApiError, type Result } from '$lib/types/result';
import { CONVERSATION_MAX_ATTACHMENTS } from '$lib/constants/conversation-files';

interface ConversationTransportOptions {
	identity?: RequesterIdentity | null;
	fetchImpl?: typeof fetch;
}

export interface ConversationLoadOptions extends ConversationTransportOptions {
	cursor?: string | null;
	after?: string | null;
	limit?: number;
}

export interface MessageDraft {
	content: string;
	references: ConversationReferenceRequest[];
	attachments: File[];
}

export interface MessageValidation {
	content: string;
	references: ConversationReferenceRequest[];
	attachments: File[];
	error: string | null;
}

export interface MessagePermissions {
	actorId: string;
	isRequester: boolean;
	canReply: boolean;
	canWrite: boolean;
	canModerate: boolean;
	responseLocked: boolean;
	isTerminal: boolean;
	now?: number;
}

function mapConversationError(error: unknown, fallback: string): Result<never> {
	if (error instanceof ConversationContractError) {
		return {
			ok: false,
			error: {
				message: 'A Conversa retornou dados inválidos. Atualize a página e tente novamente.'
			}
		};
	}

	if (error instanceof ApiError) {
		return {
			ok: false,
			error: {
				status: error.status,
				code: error.code,
				message:
					error.status === 401
						? 'Sua sessão expirou. Entre novamente para continuar.'
						: error.status === 403
							? 'Você não tem permissão para acessar esta Conversa.'
							: error.status === 404
								? 'Conversa não encontrada.'
								: error.status === 400
									? error.message ||
										'Mensagem ou anexo inválido. Confira os dados e tente novamente.'
									: error.status === 409
										? 'A Conversa mudou. Atualize a página antes de tentar novamente.'
										: error.status === 429
											? 'Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.'
											: fallback
			}
		};
	}

	return { ok: false, error: { message: 'Não foi possível conectar ao servidor.' } };
}

async function runConversationRequest<T>(
	request: () => Promise<T>,
	fallback: string
): Promise<Result<T>> {
	try {
		return { ok: true, data: await request() };
	} catch (error) {
		return mapConversationError(error, fallback);
	}
}

export function loadConversation(
	protocol: string,
	options: ConversationLoadOptions = {}
): Promise<Result<ConversationResponse>> {
	const requestOptions: GetConversationOptions = {
		identity: options.identity,
		cursor: options.cursor,
		after: options.after,
		limit: options.limit,
		fetchImpl: options.fetchImpl
	};

	return runConversationRequest(async () => {
		const response = await getConversationApi(protocol, requestOptions);
		return parseConversationResponse(response);
	}, 'Não foi possível carregar a Conversa.');
}

export function markConversationRead(
	protocol: string,
	lastMessageId: string
): Promise<Result<ConversationUnread>> {
	return runConversationRequest(
		async () => (await markConversationReadApi(protocol, lastMessageId)).unread,
		'Não foi possível registrar a leitura da Conversa.'
	);
}

export function updateConversationResponse(
	protocol: string,
	unlocked: boolean
): Promise<Result<ConversationState>> {
	return runConversationRequest(
		async () => (await updateConversationResponseApi(protocol, unlocked)).state,
		'Não foi possível atualizar a resposta da Conversa.'
	);
}

export function sendConversationMessage(
	protocol: string,
	draft: MessageDraft,
	options: ConversationTransportOptions = {}
): Promise<Result<ConversationMessage>> {
	const validation = validateMessageDraft(draft);

	if (validation.error) {
		return Promise.resolve({ ok: false, error: { message: validation.error } });
	}

	const payload: CreateConversationMessageRequest = {
		content: validation.content,
		references: validation.references.length > 0 ? validation.references : undefined
	};

	return runConversationRequest(
		() =>
			createConversationMessageApi(
				protocol,
				payload,
				options.identity,
				validation.attachments,
				options.fetchImpl
			),
		'Não foi possível enviar a Mensagem.'
	);
}

export function editConversationMessage(
	protocol: string,
	messageId: string,
	draft: MessageDraft,
	removeAttachmentIds: string[] = [],
	options: ConversationTransportOptions = {}
): Promise<Result<ConversationMessage>> {
	const validation = validateMessageDraft(draft);

	if (validation.error) {
		return Promise.resolve({ ok: false, error: { message: validation.error } });
	}

	const payload: UpdateConversationMessageRequest = {
		content: validation.content,
		references: validation.references,
		removeAttachmentIds: removeAttachmentIds.length > 0 ? removeAttachmentIds : undefined
	};

	return runConversationRequest(
		() =>
			updateConversationMessageApi(
				protocol,
				messageId,
				payload,
				validation.attachments,
				options.fetchImpl
			),
		'Não foi possível editar a Mensagem.'
	);
}

export function deleteConversationMessage(
	protocol: string,
	messageId: string
): Promise<Result<ConversationMessage>> {
	return runConversationRequest(
		() => deleteConversationMessageApi(protocol, messageId),
		'Não foi possível excluir a Mensagem.'
	);
}

export async function downloadConversationAttachment(
	protocol: string,
	downloadUrl: string,
	identity?: RequesterIdentity | null,
	fetchImpl?: typeof fetch
): Promise<Result<{ blob: Blob; fileName: string }>> {
	try {
		const response = await downloadConversationAttachmentApi(
			protocol,
			downloadUrl,
			identity,
			fetchImpl
		);
		const disposition = response.headers.get('Content-Disposition') ?? '';
		const utf8Name = /filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i.exec(disposition)?.[1];
		const plainName = /filename\s*=\s*"?([^";]+)"?/i.exec(disposition)?.[1];
		const encodedName = (utf8Name ?? plainName)?.trim();

		let fileName = 'anexo';
		if (encodedName) {
			try {
				fileName = decodeURIComponent(encodedName);
			} catch {
				fileName = encodedName;
			}
		}
		const blob = await response.blob();

		return { ok: true, data: { blob, fileName } };
	} catch (error) {
		return mapConversationError(error, 'Não foi possível baixar o anexo.');
	}
}

export function validateMessageDraft(draft: MessageDraft): MessageValidation {
	const content = draft.content.trim();
	const references = draft.references;
	const attachments = draft.attachments;

	if (content.length > CONVERSATION_MAX_MESSAGE_LENGTH) {
		return {
			content,
			references,
			attachments,
			error: `A Mensagem deve ter no máximo ${CONVERSATION_MAX_MESSAGE_LENGTH} caracteres.`
		};
	}

	if (references.length > CONVERSATION_MAX_REFERENCES) {
		return {
			content,
			references,
			attachments,
			error: `Use no máximo ${CONVERSATION_MAX_REFERENCES} Referências por Mensagem.`
		};
	}

	if (attachments.length > CONVERSATION_MAX_ATTACHMENTS) {
		return {
			content,
			references,
			attachments,
			error: `Envie no máximo ${CONVERSATION_MAX_ATTACHMENTS} anexos por Mensagem.`
		};
	}

	if (content.length === 0 && attachments.length === 0) {
		return {
			content,
			references,
			attachments,
			error: 'Escreva uma Mensagem ou anexe ao menos um arquivo.'
		};
	}

	return { content, references, attachments, error: null };
}

export function isDeletedMessage(message: ConversationMessage): boolean {
	return message.deletedAt !== null;
}

export function isSystemMessage(message: ConversationMessage): boolean {
	return message.author.kind === 'system';
}

function isWithinEditWindow(
	message: ConversationMessage,
	permissions: MessagePermissions
): boolean {
	const createdAt = Date.parse(message.createdAt);

	if (Number.isNaN(createdAt)) return false;

	return (permissions.now ?? Date.now()) - createdAt <= CONVERSATION_EDIT_WINDOW_MS;
}

function canModifyOwnMessage(
	message: ConversationMessage,
	permissions: MessagePermissions
): boolean {
	if (isSystemMessage(message) || isDeletedMessage(message) || permissions.isTerminal) return false;
	if (permissions.isRequester && (!permissions.canReply || permissions.responseLocked))
		return false;
	if (!permissions.isRequester && !permissions.canWrite) return false;
	if (message.author.id !== permissions.actorId) return false;

	return isWithinEditWindow(message, permissions);
}

export function isMessageEditable(
	message: ConversationMessage,
	permissions: MessagePermissions
): boolean {
	return canModifyOwnMessage(message, permissions);
}

export function isMessageDeletable(
	message: ConversationMessage,
	permissions: MessagePermissions
): boolean {
	if (isSystemMessage(message) || isDeletedMessage(message)) return false;
	if (permissions.canModerate) return true;

	return canModifyOwnMessage(message, permissions);
}

export function isMessageModeratable(
	message: ConversationMessage,
	permissions: MessagePermissions
): boolean {
	return (
		permissions.canModerate &&
		!isDeletedMessage(message) &&
		!isSystemMessage(message) &&
		message.author.id !== permissions.actorId
	);
}

export function sortMessages(messages: readonly ConversationMessage[]): ConversationMessage[] {
	return [...messages].sort((a, b) => {
		const aId = Number(a.id);
		const bId = Number(b.id);

		if (Number.isFinite(aId) && Number.isFinite(bId) && aId !== bId) return aId - bId;

		const byDate = a.createdAt.localeCompare(b.createdAt);
		return byDate !== 0 ? byDate : a.id.localeCompare(b.id);
	});
}

export function mergeMessages(
	current: readonly ConversationMessage[],
	incoming: readonly ConversationMessage[]
): ConversationMessage[] {
	const byId = new Map(current.map((message) => [message.id, message]));

	for (const message of incoming) {
		byId.set(message.id, message);
	}

	return sortMessages([...byId.values()]);
}

export function applyMessage(
	current: readonly ConversationMessage[],
	message: ConversationMessage
): ConversationMessage[] {
	return mergeMessages(current, [message]);
}

export function findReference(
	catalog: readonly ConversationReference[],
	reference: ConversationReferenceRequest
): ConversationReference | null {
	return (
		catalog.find((item) => item.type === reference.type && item.targetId === reference.targetId) ??
		null
	);
}

export function toReferenceRequest(reference: ConversationReference): ConversationReferenceRequest {
	return { type: reference.type, targetId: reference.targetId };
}

export function referenceKey(reference: ConversationReferenceRequest): string {
	return `${reference.type}:${reference.targetId}`;
}

export function describeReceipt(receipt: ConversationReceipt | null): string | null {
	if (!receipt) return null;
	if (receipt.readAt) return 'Lida';
	if (receipt.deliveredAt) return 'Entregue';
	return 'Enviada';
}

export function formatConversationBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface ComposerPolicy {
	state: ConversationState | null;
	isRequester: boolean;
	canReply: boolean;
	canWrite: boolean;
	readOnly: boolean;
	hasError: boolean;
}

export interface ComposerState {
	canSend: boolean;
	disabledReason: string;
}

export function resolveComposerState(policy: ComposerPolicy): ComposerState {
	const { state } = policy;
	let canSend = false;

	if (!policy.readOnly && !policy.hasError && state) {
		if (!state.awaitingResponsible && !state.isTerminal) {
			canSend = policy.isRequester ? policy.canReply && !state.responseLocked : policy.canWrite;
		}
	}

	let disabledReason = '';

	if (policy.hasError) disabledReason = 'Não foi possível carregar a Conversa.';
	else if (!state) disabledReason = 'Carregando a Conversa…';
	else if (state.awaitingResponsible)
		disabledReason = 'Aguardando designação do Responsável. Ninguém pode enviar Mensagens ainda.';
	else if (state.isTerminal)
		disabledReason = 'A solicitação foi encerrada. A Conversa está somente para leitura.';
	else if (policy.isRequester && !policy.canReply)
		disabledReason = 'Você não tem permissão para responder a esta Conversa.';
	else if (policy.isRequester && state.responseLocked)
		disabledReason = 'A resposta precisa ser liberada pelo Responsável para você escrever.';
	else if (policy.readOnly)
		disabledReason = 'A Conversa está disponível apenas para leitura nesta etapa.';
	else if (!policy.isRequester && !policy.canWrite)
		disabledReason = 'Você não tem permissão para enviar Mensagens nesta Conversa.';

	return { canSend, disabledReason };
}

export function canComposeMessage(policy: ComposerPolicy): boolean {
	return resolveComposerState(policy).canSend;
}

export function composerDisabledReason(policy: ComposerPolicy): string {
	return resolveComposerState(policy).disabledReason;
}
