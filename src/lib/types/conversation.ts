// Contrato da Conversa (RF21) — espelha `src/docs/schemas/conversation.ts` do
// backend. A Conversa é separada da Pendência e da Nota interna: este arquivo
// contém apenas os tipos, constantes e validadores do transporte HTTP/WS.

export type ConversationAuthorKind = 'responsible' | 'requester' | 'system';

export interface ConversationAuthor {
	id: string;
	name: string;
	avatarUrl: string | null;
	kind: ConversationAuthorKind;
}

export type ConversationReferenceType = 'field' | 'attachment' | 'pendency';

export interface ConversationReferenceRequest {
	type: ConversationReferenceType;
	targetId: string;
}

/** Chave estável de uma Referência, usada para casar seleção, catálogo e tokens. */
export function referenceKey(reference: ConversationReferenceRequest): string {
	return `${reference.type}:${reference.targetId}`;
}

export interface ConversationReference {
	type: ConversationReferenceType;
	targetId: string;
	name: string;
	value: string | null;
	available: boolean;
	downloadUrl: string | null;
}

export interface ConversationAttachment {
	id: string;
	fileName: string;
	mimeType: string;
	sizeBytes: number;
	origin: 'conversation';
	canDownload: boolean;
	downloadUrl: string;
}

export interface ConversationMessage {
	id: string;
	content: string | null;
	author: ConversationAuthor;
	createdAt: string;
	editedAt: string | null;
	deletedAt: string | null;
	deletedBy: ConversationAuthor | null;
	attachments: ConversationAttachment[];
	references: ConversationReference[];
}

export interface ConversationState {
	responseLocked: boolean;
	awaitingResponsible: boolean;
	isTerminal: boolean;
}

export interface ConversationUnread {
	count: number;
	hasUnread: boolean;
	lastUnreadAt: string | null;
}

export interface ConversationReceipt {
	messageId: string;
	deliveredAt: string | null;
	readAt: string | null;
}

export interface ConversationResponse {
	protocol: string;
	state: ConversationState;
	items: ConversationMessage[];
	referenceCatalog: ConversationReference[];
	unread: ConversationUnread;
	receipts: ConversationReceipt[];
	nextCursor: string | null;
	pollCursor: string | null;
}

export interface MarkConversationReadRequest {
	lastMessageId: string;
}

export interface ConversationReadResponse {
	unread: ConversationUnread;
}

export interface ConversationStateResponse {
	protocol: string;
	state: ConversationState;
}

export interface UpdateConversationResponseRequest {
	unlocked: boolean;
}

export interface CreateConversationMessageRequest {
	content?: string;
	references?: ConversationReferenceRequest[];
}

export interface UpdateConversationMessageRequest {
	content?: string;
	references?: ConversationReferenceRequest[];
	removeAttachmentIds?: string[];
}

export const CONVERSATION_MAX_MESSAGE_LENGTH = 2000;
export const CONVERSATION_MAX_REFERENCES = 20;
export const CONVERSATION_EDIT_WINDOW_MS = 15 * 60 * 1000;
export const CONVERSATION_POLL_INTERVAL_MS = 2000;
export const CONVERSATION_TYPING_TIMEOUT_MS = 3000;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function isNullableString(value: unknown): value is string | null {
	return value === null || typeof value === 'string';
}

function isAuthor(value: unknown): value is ConversationAuthor {
	if (!isRecord(value)) return false;

	return (
		typeof value.id === 'string' &&
		typeof value.name === 'string' &&
		isNullableString(value.avatarUrl) &&
		(value.kind === 'responsible' || value.kind === 'requester' || value.kind === 'system')
	);
}

function isReferenceType(value: unknown): value is ConversationReferenceType {
	return value === 'field' || value === 'attachment' || value === 'pendency';
}

function isReference(value: unknown): value is ConversationReference {
	if (!isRecord(value)) return false;

	return (
		isReferenceType(value.type) &&
		typeof value.targetId === 'string' &&
		typeof value.name === 'string' &&
		isNullableString(value.value) &&
		typeof value.available === 'boolean' &&
		isNullableString(value.downloadUrl)
	);
}

function isAttachment(value: unknown): value is ConversationAttachment {
	if (!isRecord(value)) return false;

	return (
		typeof value.id === 'string' &&
		typeof value.fileName === 'string' &&
		typeof value.mimeType === 'string' &&
		typeof value.sizeBytes === 'number' &&
		value.origin === 'conversation' &&
		typeof value.canDownload === 'boolean' &&
		typeof value.downloadUrl === 'string'
	);
}

function isMessage(value: unknown): value is ConversationMessage {
	if (!isRecord(value)) return false;

	return (
		typeof value.id === 'string' &&
		isNullableString(value.content) &&
		isAuthor(value.author) &&
		typeof value.createdAt === 'string' &&
		isNullableString(value.editedAt) &&
		isNullableString(value.deletedAt) &&
		(value.deletedBy === null || isAuthor(value.deletedBy)) &&
		Array.isArray(value.attachments) &&
		value.attachments.every(isAttachment) &&
		Array.isArray(value.references) &&
		value.references.every(isReference)
	);
}

export function isConversationMessage(value: unknown): value is ConversationMessage {
	return isMessage(value);
}

function isState(value: unknown): value is ConversationState {
	if (!isRecord(value)) return false;

	return (
		typeof value.responseLocked === 'boolean' &&
		typeof value.awaitingResponsible === 'boolean' &&
		typeof value.isTerminal === 'boolean'
	);
}

function isUnread(value: unknown): value is ConversationUnread {
	if (!isRecord(value)) return false;

	return (
		typeof value.count === 'number' &&
		typeof value.hasUnread === 'boolean' &&
		isNullableString(value.lastUnreadAt)
	);
}

function isReceipt(value: unknown): value is ConversationReceipt {
	if (!isRecord(value)) return false;

	return (
		typeof value.messageId === 'string' &&
		isNullableString(value.deliveredAt) &&
		isNullableString(value.readAt)
	);
}

function isConversationResponse(value: unknown): value is ConversationResponse {
	if (!isRecord(value)) return false;

	return (
		typeof value.protocol === 'string' &&
		isState(value.state) &&
		Array.isArray(value.items) &&
		value.items.every(isMessage) &&
		Array.isArray(value.referenceCatalog) &&
		value.referenceCatalog.every(isReference) &&
		isUnread(value.unread) &&
		Array.isArray(value.receipts) &&
		value.receipts.every(isReceipt) &&
		isNullableString(value.nextCursor) &&
		isNullableString(value.pollCursor)
	);
}

export class ConversationContractError extends Error {
	constructor(message = 'Resposta da Conversa inválida.') {
		super(message);
		this.name = 'ConversationContractError';
	}
}

export function parseConversationResponse(value: unknown): ConversationResponse {
	if (!isConversationResponse(value)) {
		throw new ConversationContractError();
	}

	return value;
}
