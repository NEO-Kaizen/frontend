import { SvelteMap } from 'svelte/reactivity';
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
import type {
	ConversationMessage,
	ConversationReceipt,
	ConversationReference,
	ConversationResponse,
	ConversationState as ConversationStateData,
	ConversationUnread
} from '$lib/types/conversation';
import type { RequesterIdentity } from '$lib/types/requester-tracking';
import type { Result } from '$lib/types/result';

export type ConversationStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface ConversationInitializeOptions {
	protocol: string;
	identity?: RequesterIdentity | null;
	fetchImpl?: typeof fetch;
	canMarkRead?: boolean;
}

function emptyUnread(): ConversationUnread {
	return { count: 0, hasUnread: false, lastUnreadAt: null };
}

export class ConversationState {
	protocol = $state('');
	identity = $state<RequesterIdentity | null>(null);
	fetchImpl: typeof fetch | undefined;
	canMarkRead = true;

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

	private loadVersion = 0;

	initialize(options: ConversationInitializeOptions): void {
		this.reset();
		this.protocol = options.protocol;
		this.identity = options.identity ?? null;
		this.fetchImpl = options.fetchImpl;
		this.canMarkRead = options.canMarkRead ?? true;
	}

	reset(): void {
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

		this.applyResponse(result.data, isOlder);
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
		const result = await markConversationRead(this.protocol, lastMessage);

		if (version === this.loadVersion) {
			this.isMarkingRead = false;
			if (result.ok) this.unread = result.data;
		}

		return result;
	}

	async sendMessage(draft: MessageDraft): Promise<Result<ConversationMessage>> {
		if (this.isSending) {
			return { ok: false, error: { message: 'Aguarde o envio da Mensagem anterior.' } };
		}

		const version = this.loadVersion;
		this.isSending = true;

		const result = await sendConversationMessage(this.protocol, draft, {
			identity: this.identity,
			fetchImpl: this.fetchImpl
		});

		if (version !== this.loadVersion) return result;

		this.isSending = false;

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
		const result = await updateConversationResponse(this.protocol, unlocked);

		if (version !== this.loadVersion) return result;

		this.isUpdatingResponse = false;

		if (result.ok) {
			this.state = result.data;
			await this.refresh();
		}

		return result;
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

	private applyResponse(response: ConversationResponse, isOlder: boolean): void {
		this.state = response.state;

		if (isOlder) {
			this.messages = mergeMessages(response.items, this.messages);
		} else {
			this.messages = mergeMessages(this.messages, response.items);
		}

		// O catálogo pode não vir em uma página antiga; nunca apague o atual
		// por causa de uma resposta paginada.
		if (!isOlder || response.referenceCatalog.length > 0) {
			this.catalog = response.referenceCatalog;
		}

		this.unread = response.unread;
		this.applyReceipts(response.receipts);
		this.nextCursor = response.nextCursor;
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
