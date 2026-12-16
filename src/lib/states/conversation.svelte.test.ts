import { describe, expect, it, vi } from 'vitest';
import type { ConversationMessage } from '$lib/types/conversation';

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

describe('ConversationState', () => {
	it('limpa o histórico e os cursores ao trocar de Conversa', () => {
		const state = new ConversationState();

		state.initialize({ protocol: 'MAAT-AAAA-AAAA' });
		state.status = 'ready';
		state.error = 'erro antigo';
		state.messages = [message];
		state.state = { responseLocked: false, awaitingResponsible: false, isTerminal: true };
		state.unread = { count: 2, hasUnread: true, lastUnreadAt: message.createdAt };
		state.receipts = [{ messageId: message.id, deliveredAt: null, readAt: message.createdAt }];
		state.nextCursor = '1';
		state.pollCursor = '1';
		state.isLoadingOlder = true;
		state.isSending = true;
		state.isUpdatingResponse = true;
		state.isMarkingRead = true;

		state.initialize({ protocol: 'MAAT-BBBB-BBBB', canMarkRead: false });

		expect(state.protocol).toBe('MAAT-BBBB-BBBB');
		expect(state.status).toBe('idle');
		expect(state.error).toBeNull();
		expect(state.messages).toEqual([]);
		expect(state.state).toBeNull();
		expect(state.unread).toEqual({ count: 0, hasUnread: false, lastUnreadAt: null });
		expect(state.receipts).toEqual([]);
		expect(state.nextCursor).toBeNull();
		expect(state.pollCursor).toBeNull();
		expect(state.isLoadingOlder).toBe(false);
		expect(state.isSending).toBe(false);
		expect(state.isUpdatingResponse).toBe(false);
		expect(state.isMarkingRead).toBe(false);
		expect(state.canMarkRead).toBe(false);
	});
});
