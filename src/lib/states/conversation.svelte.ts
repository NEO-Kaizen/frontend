import { browser } from '$app/environment';
import { SvelteMap } from 'svelte/reactivity';
import {
	createConversationStream,
	type ConversationStreamHandle
} from '$lib/services/conversation-stream.service';
import type { ConversationServerEvent } from '$lib/types/conversation-ws';
import {
	deleteConversationMessage,
	editConversationMessage,
	loadConversation,
	markConversationRead,
	mergeMessages,
	sendConversationMessage,
	updateConversationResponse,
	type ConversationLoadOptions,
	type MessageDraft
} from '$lib/services/conversation.service';
import {
	CONVERSATION_POLL_INTERVAL_MS,
	CONVERSATION_TYPING_TIMEOUT_MS,
	type ConversationMessage,
	type ConversationReceipt,
	type ConversationReference,
	type ConversationResponse,
	type ConversationState as ConversationStateData,
	type ConversationUnread
} from '$lib/types/conversation';
import type { RequesterIdentity } from '$lib/types/requester-tracking';
import type { Result } from '$lib/types/result';

export type ConversationStatus = 'idle' | 'loading' | 'ready' | 'error';
export type ConversationConnectionStatus = 'idle' | 'connecting' | 'open' | 'error' | 'closed';

export interface ConversationInitializeOptions {
	protocol: string;
	identity?: RequesterIdentity | null;
	fetchImpl?: typeof fetch;
	canMarkRead?: boolean;
	enableRealtime?: boolean;
	enablePolling?: boolean;
}

export interface ConversationTypingAuthor {
	id: string;
	name: string;
}

function emptyUnread(): ConversationUnread {
	return { count: 0, hasUnread: false, lastUnreadAt: null };
}

export class ConversationState {
	protocol = $state('');
	identity = $state<RequesterIdentity | null>(null);
	fetchImpl: typeof fetch | undefined;
	canMarkRead = true;
	enableRealtime = false;
	enablePolling = false;

	status = $state<ConversationStatus>('idle');
	error = $state<string | null>(null);
	state = $state<ConversationStateData | null>(null);
	messages = $state<ConversationMessage[]>([]);
	catalog = $state<ConversationReference[]>([]);
	unread = $state<ConversationUnread>(emptyUnread());
	receipts = $state<ConversationReceipt[]>([]);
	nextCursor = $state<string | null>(null);
	pollCursor = $state<string | null>(null);

	isLoadingOlder = $state(false);
	isSending = $state(false);
	isUpdatingResponse = $state(false);
	isMarkingRead = $state(false);
	connectionStatus = $state<ConversationConnectionStatus>('idle');
	typingAuthor = $state<ConversationTypingAuthor | null>(null);

	private loadVersion = 0;
	private stream: ConversationStreamHandle | null = null;
	private typingTimer: number | null = null;
	private lastTypingSentAt = 0;
	private pollTimer: number | null = null;
	private pollInFlight = false;
	private pollVisibilityHandler: (() => void) | null = null;

	initialize(options: ConversationInitializeOptions): void {
		this.reset();
		this.protocol = options.protocol;
		this.identity = options.identity ?? null;
		this.fetchImpl = options.fetchImpl;
		this.canMarkRead = options.canMarkRead ?? true;
		this.enableRealtime = options.enableRealtime ?? false;
		this.enablePolling = options.enablePolling ?? false;
	}

	reset(): void {
		this.disconnectRealtime();
		this.loadVersion += 1;
		this.status = 'idle';
		this.error = null;
		this.state = null;
		this.messages = [];
		this.catalog = [];
		this.unread = emptyUnread();
		this.receipts = [];
		this.nextCursor = null;
		this.pollCursor = null;
		this.isLoadingOlder = false;
		this.isSending = false;
		this.isUpdatingResponse = false;
		this.isMarkingRead = false;
	}

	async load(options: ConversationLoadOptions = {}): Promise<Result<ConversationResponse>> {
		const version = ++this.loadVersion;
		const isInitial = this.status !== 'ready';
		const isOlder = Boolean(options.cursor);

		if (isOlder) {
			if (this.isLoadingOlder || this.nextCursor === null) {
				return { ok: true, data: this.toResponse() };
			}
			this.isLoadingOlder = true;
		} else if (isInitial) {
			this.status = 'loading';
			this.error = null;
		}

		const result = await loadConversation(this.protocol, {
			...options,
			identity: this.identity,
			fetchImpl: this.fetchImpl
		});

		if (version !== this.loadVersion) {
			if (isOlder) this.isLoadingOlder = false;
			return { ok: true, data: this.toResponse() };
		}

		if (isOlder) this.isLoadingOlder = false;

		if (!result.ok) {
			if (isInitial) {
				this.status = 'error';
				this.error = result.error.message;
			} else {
				this.error = result.error.message;
			}
			return { ok: false, error: result.error };
		}

		this.applyResponse(result.data, isOlder, Boolean(options.after));
		this.status = 'ready';
		this.error = null;

		return { ok: true, data: result.data };
	}

	async refresh(): Promise<Result<ConversationResponse>> {
		return this.load({ limit: 20 });
	}

	async loadOlder(): Promise<Result<void>> {
		if (this.nextCursor === null) return { ok: true, data: undefined };

		const result = await this.load({ cursor: this.nextCursor });

		return result.ok
			? { ok: true, data: undefined }
			: { ok: false, error: { status: result.error.status, message: result.error.message } };
	}

	async markRead(messageId?: string): Promise<Result<ConversationUnread>> {
		if (!this.canMarkRead || this.isMarkingRead) return { ok: true, data: this.unread };

		const lastMessage = messageId ?? this.messages.at(-1)?.id;

		if (!lastMessage) return { ok: true, data: this.unread };

		const version = this.loadVersion;
		this.isMarkingRead = true;

		let result: Awaited<ReturnType<typeof markConversationRead>>;

		try {
			result = await markConversationRead(this.protocol, lastMessage);
		} finally {
			this.isMarkingRead = false;
		}

		if (version === this.loadVersion && result.ok) this.unread = result.data;

		return result;
	}

	async sendMessage(draft: MessageDraft): Promise<Result<ConversationMessage>> {
		if (this.isSending) {
			return { ok: false, error: { message: 'Aguarde o envio da Mensagem anterior.' } };
		}

		const version = this.loadVersion;
		this.isSending = true;

		let result: Awaited<ReturnType<typeof sendConversationMessage>>;

		try {
			result = await sendConversationMessage(this.protocol, draft, {
				identity: this.identity,
				fetchImpl: this.fetchImpl
			});
		} finally {
			this.isSending = false;
		}

		if (version !== this.loadVersion) return result;

		if (result.ok) {
			this.applyMessage(result.data);
			void this.markRead(result.data.id);
		} else if (result.error.status === 409) {
			await this.refresh();
		}

		return result;
	}

	async editMessage(
		messageId: string,
		draft: MessageDraft,
		removeAttachmentIds: string[] = []
	): Promise<Result<ConversationMessage>> {
		const version = this.loadVersion;
		const result = await editConversationMessage(
			this.protocol,
			messageId,
			draft,
			removeAttachmentIds,
			{ identity: this.identity, fetchImpl: this.fetchImpl }
		);

		if (version === this.loadVersion) {
			if (result.ok) {
				this.applyMessage(result.data);
			} else if (result.error.status === 409) {
				await this.refresh();
			}
		}

		return result;
	}

	async deleteMessage(messageId: string): Promise<Result<ConversationMessage>> {
		const version = this.loadVersion;
		const result = await deleteConversationMessage(this.protocol, messageId);

		if (version === this.loadVersion) {
			if (result.ok) {
				this.applyMessage(result.data);
			} else if (result.error.status === 409) {
				await this.refresh();
			}
		}

		return result;
	}

	async setResponse(unlocked: boolean): Promise<Result<ConversationStateData>> {
		if (this.isUpdatingResponse) {
			return { ok: false, error: { message: 'Aguarde a atualização da resposta.' } };
		}

		const version = this.loadVersion;
		this.isUpdatingResponse = true;

		let result: Awaited<ReturnType<typeof updateConversationResponse>>;

		try {
			result = await updateConversationResponse(this.protocol, unlocked);
		} finally {
			this.isUpdatingResponse = false;
		}

		if (version !== this.loadVersion) return result;

		if (result.ok) {
			this.state = result.data;
			await this.refresh();
		}

		return result;
	}

	connectRealtime(): void {
		if (!browser || !this.enableRealtime || this.stream) return;

		this.connectionStatus = 'connecting';
		this.stream = createConversationStream({
			protocol: this.protocol,
			onOpen: () => {
				this.connectionStatus = 'open';
				void this.refresh().then(() => {
					if (document.visibilityState === 'visible') void this.markRead();
				});
			},
			onEvent: (event) => this.handleStreamEvent(event),
			onError: () => {
				this.connectionStatus = 'error';
			},
			onClose: (code) => {
				this.stream = null;
				this.connectionStatus = code === 4401 ? 'closed' : 'error';
			}
		});
	}

	disconnectRealtime(): void {
		if (this.typingTimer !== null) {
			window.clearTimeout(this.typingTimer);
			this.typingTimer = null;
		}
		this.stopPolling();
		this.typingAuthor = null;
		this.stream?.close();
		this.stream = null;
		this.connectionStatus = 'idle';
	}

	startPolling(): void {
		if (!browser || !this.enablePolling || this.pollTimer !== null) return;

		const poll = () => {
			if (document.visibilityState !== 'visible' || this.pollInFlight) return;

			this.pollInFlight = true;
			void this.load({ after: this.pollCursor, limit: 50 }).finally(() => {
				this.pollInFlight = false;
			});
		};

		this.pollVisibilityHandler = () => {
			if (document.visibilityState === 'visible') poll();
		};
		document.addEventListener('visibilitychange', this.pollVisibilityHandler);
		this.pollTimer = window.setInterval(poll, CONVERSATION_POLL_INTERVAL_MS);
		poll();
	}

	stopPolling(): void {
		if (this.pollTimer !== null) {
			window.clearInterval(this.pollTimer);
			this.pollTimer = null;
		}
		if (this.pollVisibilityHandler) {
			document.removeEventListener('visibilitychange', this.pollVisibilityHandler);
			this.pollVisibilityHandler = null;
		}
		this.pollInFlight = false;
	}

	notifyTyping(): void {
		if (!this.stream) return;

		const now = Date.now();

		if (now - this.lastTypingSentAt < 2000) return;

		this.lastTypingSentAt = now;
		this.stream.sendTyping();
	}

	private handleStreamEvent(event: ConversationServerEvent): void {
		if (event.type === 'message.created') {
			this.applyMessage(event.message);
			if (this.canMarkRead && document.visibilityState === 'visible') {
				void this.markRead(event.message.id);
			}
			return;
		}

		if (event.type === 'message.updated' || event.type === 'message.deleted') {
			this.applyMessage(event.message);
			return;
		}

		if (event.type === 'response.unlocked' || event.type === 'response.locked') {
			this.state = event.state;
			if (event.message) this.applyMessage(event.message);
			return;
		}

		if (event.type === 'message.delivered' || event.type === 'message.read') {
			this.applyReceipts(
				event.messageIds.map((messageId) => ({
					messageId,
					deliveredAt: event.type === 'message.delivered' ? event.at : null,
					readAt: event.type === 'message.read' ? event.at : null
				}))
			);
			return;
		}

		if (event.type === 'typing') {
			this.typingAuthor = { id: event.author.id, name: event.author.name };
			if (this.typingTimer !== null) window.clearTimeout(this.typingTimer);
			this.typingTimer = window.setTimeout(() => {
				this.typingAuthor = null;
				this.typingTimer = null;
			}, CONVERSATION_TYPING_TIMEOUT_MS);
			return;
		}

		if (event.type === 'error') {
			if (event.code === 'request_not_found' || event.code === 'session_revoked') {
				this.disconnectRealtime();
				this.connectionStatus = 'closed';
			}
		}
	}

	applyReceipts(receipts: ConversationReceipt[]): void {
		const byId = new SvelteMap(this.receipts.map((receipt) => [receipt.messageId, receipt]));

		for (const receipt of receipts) {
			const current = byId.get(receipt.messageId);

			byId.set(receipt.messageId, {
				messageId: receipt.messageId,
				deliveredAt: receipt.deliveredAt ?? current?.deliveredAt ?? null,
				readAt: receipt.readAt ?? current?.readAt ?? null
			});
		}

		this.receipts = [...byId.values()];
	}

	private applyResponse(
		response: ConversationResponse,
		isOlder: boolean,
		isPolling: boolean
	): void {
		this.state = response.state;

		if (isOlder) {
			this.messages = mergeMessages(response.items, this.messages);
		} else {
			this.messages = mergeMessages(this.messages, response.items);
		}

		// O catálogo pode não vir em uma página antiga nem no polling; nunca
		// apague o atual. O `nextCursor` também é da paginação inicial e o
		// polling não pode zerá-lo.
		if (!isPolling) {
			this.nextCursor = response.nextCursor;
			if (!isOlder || response.referenceCatalog.length > 0) {
				this.catalog = response.referenceCatalog;
			}
		} else if (response.referenceCatalog.length > 0) {
			this.catalog = response.referenceCatalog;
		}

		this.unread = response.unread;
		this.applyReceipts(response.receipts);
		this.pollCursor = response.pollCursor;
	}

	private applyMessage(message: ConversationMessage): void {
		this.messages = mergeMessages(this.messages, [message]);
	}

	private toResponse(): ConversationResponse {
		return {
			protocol: this.protocol,
			state: this.state ?? {
				responseLocked: true,
				awaitingResponsible: false,
				isTerminal: false
			},
			items: this.messages,
			referenceCatalog: this.catalog,
			unread: this.unread,
			receipts: this.receipts,
			nextCursor: this.nextCursor,
			pollCursor: this.pollCursor
		};
	}
}
