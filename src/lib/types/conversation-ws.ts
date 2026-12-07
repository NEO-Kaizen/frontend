import {
	isConversationMessage,
	type ConversationMessage,
	type ConversationState
} from './conversation';

// Protocolo do WebSocket da Conversa (RF21). O envio de Mensagem continua
// HTTP; este arquivo cobre somente eventos de transporte.

export interface ConversationSubscribeMessage {
	type: 'subscribe' | 'unsubscribe';
	protocol: string;
}

export interface ConversationTypingMessage {
	type: 'typing';
	protocol: string;
}

export type ConversationClientMessage =
	| ConversationSubscribeMessage
	| ConversationTypingMessage;

export interface ConversationSubscribedEvent {
	type: 'subscribed' | 'unsubscribed';
	protocol: string;
}

export interface ConversationMessageEvent {
	type: 'message.created' | 'message.updated' | 'message.deleted';
	protocol: string;
	message: ConversationMessage;
}

export interface ConversationResponseEvent {
	type: 'response.unlocked' | 'response.locked';
	protocol: string;
	state: ConversationState;
	message?: ConversationMessage;
}

export interface ConversationReceiptEvent {
	type: 'message.delivered' | 'message.read';
	protocol: string;
	messageIds: string[];
	userId: string;
	at: string;
}

export interface ConversationTypingEvent {
	type: 'typing';
	protocol: string;
	author: { id: string; name: string; kind: string };
}

export interface ConversationErrorEvent {
	type: 'error';
	code: string;
	message: string;
}

export type ConversationServerEvent =
	| ConversationSubscribedEvent
	| ConversationMessageEvent
	| ConversationResponseEvent
	| ConversationReceiptEvent
	| ConversationTypingEvent
	| ConversationErrorEvent;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function isState(value: unknown): value is ConversationState {
	if (!isRecord(value)) return false;

	return (
		typeof value.responseLocked === 'boolean' &&
		typeof value.awaitingResponsible === 'boolean' &&
		typeof value.isTerminal === 'boolean'
	);
}

function isReceiptEvent(value: Record<string, unknown>): boolean {
	return (
		(value.type === 'message.delivered' || value.type === 'message.read') &&
		typeof value.protocol === 'string' &&
		Array.isArray(value.messageIds) &&
		value.messageIds.every((id) => typeof id === 'string') &&
		typeof value.userId === 'string' &&
		typeof value.at === 'string'
	);
}

export function parseConversationServerEvent(data: string): ConversationServerEvent | null {
	let parsed: unknown;

	try {
		parsed = JSON.parse(data);
	} catch {
		return null;
	}

	if (!isRecord(parsed) || typeof parsed.type !== 'string') return null;

	if (parsed.type === 'subscribed' || parsed.type === 'unsubscribed') {
		return typeof parsed.protocol === 'string'
			? { type: parsed.type, protocol: parsed.protocol }
			: null;
	}

	if (
		parsed.type === 'message.created' ||
		parsed.type === 'message.updated' ||
		parsed.type === 'message.deleted'
	) {
		if (typeof parsed.protocol !== 'string' || !isConversationMessage(parsed.message)) return null;
		return {
			type: parsed.type,
			protocol: parsed.protocol,
			message: parsed.message
		};
	}

	if (parsed.type === 'response.unlocked' || parsed.type === 'response.locked') {
		if (typeof parsed.protocol !== 'string' || !isState(parsed.state)) return null;
		return {
			type: parsed.type,
			protocol: parsed.protocol,
			state: parsed.state,
			message: isConversationMessage(parsed.message) ? parsed.message : undefined
		};
	}

	if (isReceiptEvent(parsed)) {
		return {
			type: parsed.type as 'message.delivered' | 'message.read',
			protocol: parsed.protocol as string,
			messageIds: parsed.messageIds as string[],
			userId: parsed.userId as string,
			at: parsed.at as string
		};
	}

	if (parsed.type === 'typing') {
		if (typeof parsed.protocol !== 'string' || !isRecord(parsed.author)) return null;
		const author = parsed.author;
		if (
			typeof author.id !== 'string' ||
			typeof author.name !== 'string' ||
			typeof author.kind !== 'string'
		)
			return null;
		return {
			type: 'typing',
			protocol: parsed.protocol,
			author: { id: author.id, name: author.name, kind: author.kind }
		};
	}

	if (parsed.type === 'error') {
		return {
			type: 'error',
			code: typeof parsed.code === 'string' ? parsed.code : 'internal_error',
			message: typeof parsed.message === 'string' ? parsed.message : 'Erro na Conversa.'
		};
	}

	return null;
}
