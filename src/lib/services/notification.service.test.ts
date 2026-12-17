import { describe, expect, it, vi } from 'vitest';
import type { NotificationItem } from '$lib/types/notification';
vi.mock('$env/dynamic/public', () => ({
	env: { PUBLIC_API_URL: 'http://localhost:3000' }
}));

import {
	describeNotification,
	isConversationMessageNotification,
	isConversationNotification
} from './notification.service';

function item(overrides: Partial<NotificationItem> = {}): NotificationItem {
	return {
		id: '1',
		type: 'conversation_message_from_responsible',
		payload: {
			type: 'conversation_message_from_responsible',
			protocol: 'MAAT-8K3P-9X2M',
			title: 'Automatizar conciliação bancária',
			actor: { id: '107', name: 'Roberta Analista', kind: 'responsible' }
		},
		readAt: null,
		createdAt: '2026-12-07T12:00:00.000Z',
		...overrides
	};
}

describe('notification.service — Conversa', () => {
	it('usa o actor do contrato para montar o texto da Mensagem', () => {
		expect(describeNotification(item())).toBe('Nova mensagem de Roberta Analista');
	});

	it('distingue Notificação da Conversa de Mensagem da Conversa', () => {
		expect(isConversationNotification(item())).toBe(true);
		expect(isConversationMessageNotification(item())).toBe(true);
		expect(
			isConversationMessageNotification(
				item({
					type: 'conversation_unlocked',
					payload: {
						type: 'conversation_unlocked',
						protocol: 'MAAT-8K3P-9X2M',
						title: 'Automatizar conciliação bancária',
						actor: { id: '107', name: 'Roberta Analista', kind: 'responsible' }
					}
				})
			)
		).toBe(false);
	});
});
