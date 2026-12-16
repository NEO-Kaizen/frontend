import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import NotificationBell from './NotificationBell.svelte';

const mocks = vi.hoisted(() => ({
	notificationState: {
		status: 'ready',
		unreadCount: 0,
		lastArrived: null,
		initialize: vi.fn().mockResolvedValue(undefined),
		refresh: vi.fn().mockResolvedValue(undefined),
		disconnect: vi.fn()
	},
	conversationPresence: {
		isOpenAndVisible: vi.fn(() => false)
	},
	notifyInfo: vi.fn()
}));

vi.mock('$lib/states/notification.svelte', () => ({ notificationState: mocks.notificationState }));
vi.mock('$lib/services/notification.service', () => ({
	isConversationNotification: vi.fn(() => false)
}));
vi.mock('$lib/states/conversation-presence.svelte', () => ({
	conversationPresence: mocks.conversationPresence
}));
vi.mock('$lib/utils/feedback', () => ({ notifyInfo: mocks.notifyInfo }));

beforeEach(() => {
	vi.clearAllMocks();
	mocks.notificationState.status = 'ready';
	mocks.notificationState.unreadCount = 0;
	mocks.notificationState.lastArrived = null;
});

describe('NotificationBell — gatilho da sidebar', () => {
	it('considera o ícone e o texto como um único botão', async () => {
		const onToggle = vi.fn();

		render(NotificationBell, {
			props: { userId: 'usuario-ficticio-1', onToggle }
		});

		const button = screen.getByRole('button', { name: /Notificações:/ });
		const label = within(button).getByText('Notificações');

		expect(button).toContainElement(label);
		expect(screen.getAllByRole('button')).toHaveLength(1);

		await fireEvent.click(label);

		expect(onToggle).toHaveBeenCalledTimes(1);
	});
});
