import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
	ConversationMessage,
	ConversationState as ConversationStateData
} from '$lib/types/conversation';

const service = vi.hoisted(() => ({
	loadConversation: vi.fn(),
	sendConversationMessage: vi.fn(),
	markConversationRead: vi.fn(),
	updateConversationResponse: vi.fn(),
	editConversationMessage: vi.fn(),
	deleteConversationMessage: vi.fn(),
	mergeMessages: vi.fn((current: ConversationMessage[], incoming: ConversationMessage[]) => [
		...current,
		...incoming
	])
}));

vi.mock('$lib/services/conversation.service', () => service);
vi.mock('$lib/services/conversation-stream.service', () => ({
	createConversationStream: vi.fn()
}));
vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$env/dynamic/public', () => ({
	env: { PUBLIC_API_URL: 'http://localhost:3000' }
}));

import { ConversationState } from './conversation.svelte';

const message: ConversationMessage = {
	id: '1',
	content: 'Olá',
	author: { id: '7', name: 'Ana', avatarUrl: null, kind: 'responsible' },
	createdAt: '2026-12-06T12:00:00.000Z',
	editedAt: null,
	deletedAt: null,
	deletedBy: null,
	attachments: [],
	references: []
};

const conversationState: ConversationStateData = {
	responseLocked: true,
	awaitingResponsible: false,
	isTerminal: false
};

function advanceVersion(state: ConversationState): void {
	(state as unknown as { loadVersion: number }).loadVersion += 1;
}

describe('ConversationState — concorrência com refresh', () => {
	beforeEach(() => {
		service.sendConversationMessage.mockReset();
		service.markConversationRead.mockReset();
		service.updateConversationResponse.mockReset();
	});

	it('limpa isSending quando um load concorrente avança a versão', async () => {
		const state = new ConversationState();
		let resolveSend!: (value: { ok: true; data: ConversationMessage }) => void;

		service.sendConversationMessage.mockReturnValue(
			new Promise((resolve) => {
				resolveSend = resolve;
			})
		);

		const pending = state.sendMessage({ content: 'Olá', references: [], attachments: [] });
		expect(state.isSending).toBe(true);

		advanceVersion(state);
		resolveSend({ ok: true, data: message });

		await expect(pending).resolves.toMatchObject({ ok: true });
		expect(state.isSending).toBe(false);
	});

	it('limpa isUpdatingResponse quando um load concorrente avança a versão', async () => {
		const state = new ConversationState();
		let resolveResponse!: (value: { ok: true; data: ConversationStateData }) => void;

		service.updateConversationResponse.mockReturnValue(
			new Promise((resolve) => {
				resolveResponse = resolve;
			})
		);

		const pending = state.setResponse(false);
		expect(state.isUpdatingResponse).toBe(true);

		advanceVersion(state);
		resolveResponse({ ok: true, data: conversationState });

		await expect(pending).resolves.toMatchObject({ ok: true });
		expect(state.isUpdatingResponse).toBe(false);
	});

	it('limpa isMarkingRead quando um load concorrente avança a versão', async () => {
		const state = new ConversationState();
		state.messages = [message];
		let resolveRead!: (value: {
			ok: true;
			data: { count: number; hasUnread: boolean; lastUnreadAt: null };
		}) => void;

		service.markConversationRead.mockReturnValue(
			new Promise((resolve) => {
				resolveRead = resolve;
			})
		);

		const pending = state.markRead();
		expect(state.isMarkingRead).toBe(true);

		advanceVersion(state);
		resolveRead({ ok: true, data: { count: 0, hasUnread: false, lastUnreadAt: null } });

		await expect(pending).resolves.toMatchObject({ ok: true });
		expect(state.isMarkingRead).toBe(false);
	});
});
