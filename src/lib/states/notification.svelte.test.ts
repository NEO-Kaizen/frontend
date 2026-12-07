import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NotificationItem } from '$lib/types/notification';

const service = vi.hoisted(() => ({
	fetchUnreadCount: vi.fn(),
	fetchNotificationsPage: vi.fn(),
	markAsRead: vi.fn(),
	markAllAsRead: vi.fn(),
	buildNotificationStreamUrl: vi.fn(() => 'http://localhost:3000/notifications/stream'),
	isConversationMessageNotification: vi.fn(
		(item: NotificationItem) =>
			item.payload.type === 'conversation_message_from_responsible' ||
			item.payload.type === 'conversation_message_from_requester'
	)
}));

vi.mock('$lib/services/notification.service', () => service);
vi.mock('$lib/services/notification-stream.service', () => ({
	createNotificationStream: vi.fn(() => ({ close: vi.fn() }))
}));
vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$env/dynamic/public', () => ({
	env: { PUBLIC_API_URL: 'http://localhost:3000' }
}));

import { notificationState } from './notification.svelte';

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

describe('NotificationState — badge da Conversa', () => {
	beforeEach(() => {
		notificationState.reset();
		service.fetchUnreadCount.mockReset();
		service.fetchNotificationsPage.mockReset();
		service.markAsRead.mockReset();
		service.markAllAsRead.mockReset();
	});

	it('carrega a primeira página no initialize e conta só Mensagens da Conversa', async () => {
		service.fetchUnreadCount.mockResolvedValue({ ok: true, data: 2 });
		service.fetchNotificationsPage.mockResolvedValue({
			ok: true,
			data: {
				items: [
					item(),
					item({
						id: '2',
						type: 'conversation_locked',
						payload: {
							type: 'conversation_locked',
							protocol: 'MAAT-8K3P-9X2M',
							title: 'Automatizar conciliação bancária',
							actor: { id: '107', name: 'Roberta Analista', kind: 'responsible' }
						}
					})
				],
				nextCursor: 'cursor-1'
			}
		});

		await notificationState.initialize('user-1');

		expect(notificationState.items).toHaveLength(2);
		expect(notificationState.nextCursor).toBe('cursor-1');
		expect(notificationState.unreadConversationCount('MAAT-8K3P-9X2M')).toBe(1);
	});

	it('refresh preserva páginas antigas do Centro e o cursor', async () => {
		service.fetchUnreadCount.mockResolvedValue({ ok: true, data: 2 });
		service.fetchNotificationsPage
			.mockResolvedValueOnce({
				ok: true,
				data: {
					items: [
						item({ id: '1', createdAt: '2026-12-07T12:00:00.000Z' }),
						item({ id: '2', createdAt: '2026-12-07T11:00:00.000Z' })
					],
					nextCursor: 'cursor-1'
				}
			})
			.mockResolvedValueOnce({
				ok: true,
				data: {
					items: [item({ id: '3', createdAt: '2026-12-07T13:00:00.000Z' })],
					nextCursor: 'cursor-2'
				}
			});

		await notificationState.initialize('user-1');
		await notificationState.refresh();

		expect(notificationState.items.map((entry) => entry.id)).toEqual(['3', '1', '2']);
		expect(notificationState.nextCursor).toBe('cursor-1');
	});
});
