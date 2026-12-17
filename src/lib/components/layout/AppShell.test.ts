import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AppShell from './AppShell.svelte';
import type { SessionUser } from '$lib/types/auth';

const mocks = vi.hoisted(() => ({
	page: {
		data: {
			user: null as SessionUser | null,
			portalConfig: {
				platformName: 'MAAT fictício',
				statuses: [],
				assets: {
					faviconLightUrl: '/favicon-light.svg',
					faviconDarkUrl: '/favicon-dark.svg',
					logoLightUrl: '/logo-light.svg',
					logoDarkUrl: '/logo-dark.svg',
					logoUsePrimaryColor: false,
					avatarLightUrl: '/avatar-light.svg',
					avatarDarkUrl: '/avatar-dark.svg'
				}
			}
		},
		url: new URL('http://localhost/acompanhar')
	},
	afterNavigate: vi.fn(),
	goto: vi.fn(),
	getHomePath: vi.fn(),
	has: vi.fn(),
	hasAny: vi.fn(),
	can: vi.fn(),
	getThemeMode: vi.fn(() => 'light'),
	toggleTheme: vi.fn(),
	logoutNow: vi.fn(),
	searchRequests: vi.fn(),
	notificationState: {
		status: 'ready',
		unreadCount: 0,
		lastArrived: null,
		centerStatus: 'ready',
		items: [],
		nextCursor: null,
		isLoadingMore: false,
		initialize: vi.fn().mockResolvedValue(undefined),
		refresh: vi.fn().mockResolvedValue(undefined),
		disconnect: vi.fn(),
		loadCenter: vi.fn().mockResolvedValue(undefined),
		loadMore: vi.fn().mockResolvedValue({ ok: true, data: undefined }),
		markRead: vi.fn().mockResolvedValue({ ok: true, data: undefined }),
		markAllRead: vi.fn().mockResolvedValue({ ok: true, data: undefined })
	}
}));

vi.mock('$env/dynamic/public', () => ({
	env: { PUBLIC_API_URL: 'http://localhost:3000' }
}));

vi.mock('$app/state', () => ({ page: mocks.page }));

vi.mock('$app/navigation', () => ({
	goto: mocks.goto,
	afterNavigate: mocks.afterNavigate
}));

vi.mock('$app/paths', () => ({
	resolve: (route: string, params?: Record<string, string>) => {
		let path = route.replace(/\/\([^)]*\)/g, '');
		for (const [key, value] of Object.entries(params ?? {})) {
			path = path.replace(`[${key}]`, value);
		}
		return path || '/';
	}
}));

vi.mock('$lib/services/request.service', () => ({ searchRequests: mocks.searchRequests }));
vi.mock('$lib/services/access.service', () => ({
	getHomePath: mocks.getHomePath,
	has: mocks.has,
	hasAny: mocks.hasAny,
	can: mocks.can,
	resolveNotificationTarget: vi.fn(() => '/acompanhar/MAAT-1')
}));
vi.mock('$lib/states/theme.svelte', () => ({
	getThemeMode: mocks.getThemeMode,
	toggleTheme: mocks.toggleTheme
}));
vi.mock('$lib/states/session-idle.svelte', () => ({
	sessionIdleState: { logoutNow: mocks.logoutNow }
}));
vi.mock('$lib/states/notification.svelte', () => ({ notificationState: mocks.notificationState }));
vi.mock('$lib/utils/api-assets', () => ({
	resolveApiAssetUrl: (url?: string | null) => url ?? ''
}));

const usuario: SessionUser = {
	id: 'usuario-ficticio-1',
	name: 'Pessoa Fictícia',
	email: 'pessoa@exemplo.invalid',
	avatarUrl: null,
	profile: { id: '1', name: 'Solicitante', isRoot: false },
	isRoot: false,
	mustChangePassword: false,
	permissions: [{ key: 'request:track', custody: 'own' }]
};

function hasPermission(user: SessionUser | null, key: string): boolean {
	return user?.permissions.some((permission) => permission.key === key) ?? false;
}

function canWithCustody(user: SessionUser | null, key: string, custody: string): boolean {
	return (
		user?.permissions.some(
			(permission) => permission.key === key && permission.custody === custody
		) ?? false
	);
}

const children = createRawSnippet(() => ({
	render: () => '<div data-testid="conteudo">Conteúdo</div>'
}));

function renderShell(pathname = '/acompanhar') {
	mocks.page.data.user = usuario;
	mocks.page.url = new URL(pathname, 'http://localhost');
	mocks.getHomePath.mockReturnValue('/acompanhar');

	render(AppShell, { props: { children } });
}

function menuButton() {
	return screen.getByRole('button', { name: 'Abrir menu' });
}

function notificationBell() {
	return screen.getByRole('button', { name: /Notificações:/ });
}

function mockRect(overrides: Partial<DOMRect>): DOMRect {
	return {
		x: 0,
		y: 0,
		top: 0,
		left: 0,
		right: 0,
		bottom: 0,
		width: 0,
		height: 0,
		toJSON: () => ({}),
		...overrides
	} as DOMRect;
}

function setViewportWidth(width: number) {
	Object.defineProperty(window, 'innerWidth', {
		configurable: true,
		writable: true,
		value: width
	});
}

beforeEach(() => {
	vi.clearAllMocks();
	mocks.goto.mockResolvedValue(undefined);
	mocks.getThemeMode.mockReturnValue('light');
	mocks.logoutNow.mockResolvedValue(undefined);
	mocks.has.mockImplementation((key: string, user: SessionUser | null) => hasPermission(user, key));
	mocks.hasAny.mockImplementation((keys: readonly string[], user: SessionUser | null) =>
		keys.some((key) => hasPermission(user, key))
	);
	mocks.can.mockImplementation((key: string, custody: string, user: SessionUser | null) =>
		canWithCustody(user, key, custody)
	);
	mocks.notificationState.initialize.mockResolvedValue(undefined);
	mocks.notificationState.refresh.mockResolvedValue(undefined);
	mocks.notificationState.loadCenter.mockResolvedValue(undefined);
	mocks.notificationState.loadMore.mockResolvedValue({ ok: true, data: undefined });
	mocks.notificationState.markRead.mockResolvedValue({ ok: true, data: undefined });
	mocks.notificationState.markAllRead.mockResolvedValue({ ok: true, data: undefined });

	Object.defineProperty(window, 'innerWidth', {
		configurable: true,
		writable: true,
		value: 1024
	});
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('AppShell — menu mobile e Centro de Notificações', () => {
	it('fecha a sidebar ao abrir o Centro e o renderiza fora do main', async () => {
		renderShell();

		await fireEvent.click(menuButton());
		expect(menuButton()).toHaveAttribute('aria-expanded', 'true');

		await fireEvent.click(notificationBell());

		expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
		const dialog = screen.getByRole('dialog', { name: 'Centro de notificações' });
		expect(dialog.closest('.app-shell__main')).toBeNull();
	});

	it('abre o Centro com foco no botão de fechar e isola o restante do shell', async () => {
		renderShell();

		await fireEvent.click(menuButton());
		await fireEvent.click(notificationBell());

		const dialog = screen.getByRole('dialog', { name: 'Centro de notificações' });
		const close = within(dialog).getByRole('button', { name: 'Fechar centro de notificações' });

		await waitFor(() => {
			expect(close).toHaveFocus();
		});
		expect(dialog).toHaveAttribute('aria-modal', 'true');
		expect(dialog).toHaveClass('notification-center--modal');
		expect(document.querySelector('.center-backdrop')).toBeInTheDocument();
		expect(document.querySelector<HTMLElement>('.app-shell__main')?.inert).toBe(true);
		expect(document.querySelector<HTMLElement>('#app-sidebar')?.inert).toBe(true);
	});

	it('mantém o Tab dentro do Centro quando o próprio diálogo recebe foco', async () => {
		vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);

		renderShell();

		await fireEvent.click(menuButton());
		await fireEvent.click(notificationBell());

		const dialog = screen.getByRole('dialog', { name: 'Centro de notificações' });
		const close = within(dialog).getByRole('button', { name: 'Fechar centro de notificações' });

		dialog.focus();
		await fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });

		expect(close).toHaveFocus();
	});

	it('fecha o Centro com Esc e devolve o foco ao botão de menu no mobile', async () => {
		renderShell();

		await fireEvent.click(menuButton());
		await fireEvent.click(notificationBell());
		expect(screen.getByRole('dialog')).toBeInTheDocument();

		await fireEvent.keyDown(window, { key: 'Escape' });

		await waitFor(() => {
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		});
		await waitFor(() => {
			expect(menuButton()).toHaveFocus();
		});
	});

	it('devolve o foco ao sino no desktop', async () => {
		setViewportWidth(1200);

		renderShell();

		const bell = notificationBell();
		bell.focus();
		await fireEvent.click(bell);
		expect(screen.getByRole('dialog')).toBeInTheDocument();

		await fireEvent.keyDown(window, { key: 'Escape' });

		await waitFor(() => {
			expect(bell).toHaveFocus();
		});
	});

	it('no desktop abre como popover não-modal ancorado ao sino', async () => {
		setViewportWidth(1200);
		renderShell();

		const bell = notificationBell();
		const sidebar = document.querySelector<HTMLElement>('#app-sidebar');
		expect(sidebar).not.toBeNull();

		vi.spyOn(bell, 'getBoundingClientRect').mockReturnValue(
			mockRect({ left: 40, right: 80, top: 660, bottom: 700, width: 40, height: 40 })
		);
		vi.spyOn(sidebar!, 'getBoundingClientRect').mockReturnValue(
			mockRect({ right: 296, width: 296, height: 768 })
		);

		bell.focus();
		await fireEvent.click(bell);

		const dialog = screen.getByRole('dialog', { name: 'Centro de notificações' });

		expect(dialog).not.toHaveAttribute('aria-modal');
		expect(dialog).toHaveClass('notification-center--popover');
		expect(document.querySelector('.center-backdrop')).not.toBeInTheDocument();
		expect(document.querySelector<HTMLElement>('.app-shell__main')?.inert).toBe(false);
		expect(sidebar?.inert).toBe(false);
		expect(sidebar).toHaveClass('sidebar--pinned');
		expect(dialog.style.left).toBe('308px');
		expect(dialog.style.bottom).toBe('68px');
		expect(dialog.style.maxHeight).toBe('480px');
	});

	it('fecha o popover desktop pelo sino e devolve o foco', async () => {
		setViewportWidth(1200);
		renderShell();

		const bell = notificationBell();
		bell.focus();
		await fireEvent.click(bell);
		expect(screen.getByRole('dialog')).toBeInTheDocument();

		await fireEvent.pointerDown(bell);
		await fireEvent.click(bell);

		await waitFor(() => {
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		});
		await waitFor(() => {
			expect(bell).toHaveFocus();
		});
	});

	it('fecha o popover desktop ao clicar fora sem devolver o foco ao sino', async () => {
		setViewportWidth(1200);
		renderShell();

		const bell = notificationBell();
		bell.focus();
		await fireEvent.click(bell);

		const dialog = screen.getByRole('dialog', { name: 'Centro de notificações' });
		const close = within(dialog).getByRole('button', { name: 'Fechar centro de notificações' });

		await waitFor(() => {
			expect(close).toHaveFocus();
		});

		await fireEvent.pointerDown(document.body);

		await waitFor(() => {
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		});
		expect(bell).not.toHaveFocus();
	});

	it('fecha sidebar e Centro ao navegar', async () => {
		renderShell();

		await fireEvent.click(menuButton());
		await fireEvent.click(notificationBell());
		expect(screen.getByRole('dialog')).toBeInTheDocument();

		const navegar = mocks.afterNavigate.mock.calls[0]?.[0];
		expect(navegar).toBeTypeOf('function');

		navegar({
			from: { url: new URL('http://localhost/acompanhar') },
			to: { url: new URL('http://localhost/solicitacao') }
		});

		await waitFor(() => {
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		});
		expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
	});

	it('fecha a sidebar ao cruzar para uma viewport sem off-canvas', async () => {
		renderShell();

		await fireEvent.click(menuButton());
		expect(menuButton()).toHaveAttribute('aria-expanded', 'true');

		setViewportWidth(1200);
		await fireEvent.resize(window);

		expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
	});

	it('não renderiza sidebar nem menu na rota de login', () => {
		renderShell('/login');

		expect(screen.queryByRole('button', { name: 'Abrir menu' })).not.toBeInTheDocument();
		expect(screen.queryByRole('button', { name: /Notificações:/ })).not.toBeInTheDocument();
		expect(screen.getByTestId('conteudo')).toBeInTheDocument();
	});
});
