import { fireEvent, render, screen } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '$lib/types/auth';
import { overwriteGetLocale } from '$lib/paraglide/runtime.js';
import AppSidebar from './AppSidebar.svelte';

// A sidebar pode alcançar o cliente HTTP (ex.: sessão por inatividade no
// homolog), que lê a env pública. Isola o teste dessa dependência de runtime.
vi.mock('$env/dynamic/public', () => ({
	env: { PUBLIC_API_URL: 'http://localhost:3000' }
}));

// Fixa o idioma do produto nos testes, independente do navigator.language
// do ambiente (jsdom usa en-US por padrão).
overwriteGetLocale(() => 'pt-BR');

const mocks = vi.hoisted(() => ({
	page: {
		data: {
			user: null as SessionUser | null,
			portalConfig: {
				platformName: 'MAAT fictício',
				assets: {
					logoLightUrl: '/logo-light.svg',
					logoDarkUrl: '/logo-dark.svg',
					logoUsePrimaryColor: false
				}
			}
		},
		url: new URL('http://localhost/fila')
	},
	goto: vi.fn(),
	getHomePath: vi.fn(() => '/fila'),
	has: vi.fn(() => true),
	hasAny: vi.fn(() => true),
	logout: vi.fn(),
	clearDraft: vi.fn()
}));

vi.mock('$app/state', () => ({ page: mocks.page }));
vi.mock('$app/navigation', () => ({ goto: mocks.goto }));
vi.mock('$app/paths', () => ({
	resolve: (route: string) => route.replace(/\/\([^)]*\)/g, '') || '/'
}));
vi.mock('$lib/services/access.service', () => ({
	getHomePath: mocks.getHomePath,
	has: mocks.has,
	hasAny: mocks.hasAny
}));
vi.mock('$lib/services/auth.service', () => ({ logout: mocks.logout }));
vi.mock('$lib/services/solicitation-draft.service', () => ({ clearDraft: mocks.clearDraft }));
vi.mock('$lib/components/AssetImage.svelte', () => ({ default: () => null }));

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

describe('AppSidebar — recolher/expandir', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.page.data.user = usuario;
	});

	it('expande por padrão, recolhe ao acionar o botão e mantém nomes acessíveis', async () => {
		const onToggleCollapse = vi.fn();
		render(AppSidebar, { props: { onToggleCollapse } });

		const button = screen.getByRole('button', { name: 'Recolher menu' });
		expect(button).toHaveAttribute('aria-expanded', 'true');

		expect(screen.getByRole('link', { name: 'Fila Centralizada' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Sair' })).toBeInTheDocument();

		await fireEvent.click(button);
		expect(onToggleCollapse).toHaveBeenCalledTimes(1);
	});

	it('recolhida, expõe o botão de expandir e mantém os itens nomeados sem o rótulo visual', () => {
		render(AppSidebar, { props: { collapsed: true, onToggleCollapse: vi.fn() } });

		const button = screen.getByRole('button', { name: 'Expandir menu' });
		expect(button).toHaveAttribute('aria-expanded', 'false');

		expect(screen.getByRole('link', { name: 'Fila Centralizada' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Sair' })).toBeInTheDocument();
	});
});
