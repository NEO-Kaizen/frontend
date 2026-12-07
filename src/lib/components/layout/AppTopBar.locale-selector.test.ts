import { fireEvent, render, screen } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AppTopBar from './AppTopBar.svelte';
import type { SessionUser } from '$lib/types/auth';

const mocks = vi.hoisted(() => ({
	page: {
		data: {
			user: null as SessionUser | null,
			locale: 'pt-BR' as 'pt-BR' | 'en-US',
			portalConfig: {
				platformName: 'MAAT fictício',
				statuses: [],
				assets: {
					logoLightUrl: '/logo-light.svg',
					logoDarkUrl: '/logo-dark.svg',
					logoUsePrimaryColor: false,
					avatarLightUrl: '/avatar-light.svg',
					avatarDarkUrl: '/avatar-dark.svg'
				}
			}
		},
		url: new URL('http://localhost/fila')
	},
	setLocale: vi.fn(),
	goto: vi.fn(),
	afterNavigate: vi.fn(),
	getHomePath: vi.fn(() => '/fila'),
	hasAny: vi.fn(() => true),
	can: vi.fn(() => false),
	getThemeMode: vi.fn(() => 'light'),
	toggleTheme: vi.fn()
}));

vi.mock('$app/state', () => ({ page: mocks.page }));
vi.mock('$app/navigation', () => ({ goto: mocks.goto, afterNavigate: mocks.afterNavigate }));
vi.mock('$app/paths', () => ({
	resolve: (route: string) => route.replace(/\/\([^)]*\)/g, '') || '/'
}));
vi.mock('$lib/paraglide/runtime.js', () => ({
	baseLocale: 'pt-BR',
	locales: ['pt-BR', 'en-US'],
	cookieName: 'PARAGLIDE_LOCALE',
	getLocale: () => 'pt-BR',
	getTextDirection: () => 'ltr',
	overwriteGetLocale: () => {},
	setLocale: mocks.setLocale
}));
vi.mock('$lib/paraglide/messages.js', () => ({
	m: new Proxy({}, { get: (_target, key) => () => String(key) })
}));
vi.mock('$lib/services/request.service', () => ({ searchRequests: vi.fn() }));
vi.mock('$lib/services/access.service', () => ({
	getHomePath: mocks.getHomePath,
	hasAny: mocks.hasAny,
	can: mocks.can
}));
vi.mock('$lib/states/theme.svelte', () => ({
	getThemeMode: mocks.getThemeMode,
	toggleTheme: mocks.toggleTheme
}));
vi.mock('$lib/utils/api-assets', () => ({
	resolveApiAssetUrl: () => ''
}));
vi.mock('$lib/components/NotificationBell.svelte', () => ({ default: () => null }));

const usuario: SessionUser = {
	id: 'usuario-ficticio-1',
	name: 'Pessoa Fictícia',
	email: 'pessoa@exemplo.invalid',
	avatarUrl: null,
	profile: { id: '2', name: 'Analista', isRoot: false },
	isRoot: false,
	mustChangePassword: false,
	permissions: [{ key: 'queue:read', custody: 'assigned' }]
};

function renderTopBar() {
	render(AppTopBar, { props: { onMenu: vi.fn(), showMenu: false } });
}

describe('AppTopBar — seletor de idioma', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.page.data.user = usuario;
		mocks.page.data.locale = 'pt-BR';
	});

	it('lista apenas os locales suportados e parte do locale do SSR', () => {
		renderTopBar();

		const select = screen.getByRole('combobox', { name: 'layout.topbar.language' });

		expect(select).toHaveValue('pt-BR');
		expect(screen.getAllByRole('option').map((option) => option.getAttribute('value'))).toEqual([
			'pt-BR',
			'en-US'
		]);
	});

	it('troca o idioma via setLocale ao escolher en-US', async () => {
		renderTopBar();

		await fireEvent.change(screen.getByRole('combobox', { name: 'layout.topbar.language' }), {
			target: { value: 'en-US' }
		});

		expect(mocks.setLocale).toHaveBeenCalledWith('en-US');
	});

	it('ignora valores que não pertencem a locales', async () => {
		renderTopBar();

		await fireEvent.change(screen.getByRole('combobox', { name: 'layout.topbar.language' }), {
			target: { value: 'xx-XX' }
		});

		expect(mocks.setLocale).not.toHaveBeenCalled();
	});
});
