import { fireEvent, render, screen } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '$lib/types/auth';
import type { Profile } from '$lib/types/profile';
import ProfileManagement from './ProfileManagement.svelte';

const mocks = vi.hoisted(() => ({
	goto: vi.fn(),
	invalidateAll: vi.fn()
}));

vi.mock('$app/navigation', () => ({
	goto: mocks.goto,
	invalidateAll: mocks.invalidateAll
}));

vi.mock('$env/dynamic/public', () => ({ env: { PUBLIC_API_URL: 'http://localhost:3000' } }));

vi.mock('$app/paths', () => ({
	resolve: (route: string, params?: Record<string, string>) => {
		let path = route.replace(/\/\([^)]*\)/g, '');
		for (const [key, value] of Object.entries(params ?? {})) {
			path = path.replace(`[${key}]`, value);
		}
		return path;
	}
}));

const profile: Profile = {
	id: '7',
	name: 'Analista',
	description: null,
	isActive: true,
	isRoot: false,
	isAssignableTriage: false,
	isAssignableMapping: false,
	userCount: 0,
	permissions: []
};

const user = {
	id: 'user-1',
	name: 'Usuário Fictício',
	email: 'usuario@exemplo.br',
	avatarUrl: null,
	profile: { id: '3', name: 'Visualizador', isRoot: false },
	isRoot: false,
	mustChangePassword: false,
	permissions: [{ key: 'profile:read', custody: 'all' }]
} as SessionUser;

function renderPanel(canManage: boolean) {
	render(ProfileManagement, {
		props: {
			user,
			canManage,
			profilesResult: { ok: true, data: [profile] }
		}
	});
}

describe('ProfileManagement — destinos das ações de permissões', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('edita sem ?mode=view', async () => {
		renderPanel(true);

		await fireEvent.click(
			screen.getByRole('button', { name: /Editar permissões do perfil Analista/ })
		);

		expect(mocks.goto).toHaveBeenCalledWith('/usuarios/perfis/7/permissoes');
	});

	it('visualiza com ?mode=view', async () => {
		renderPanel(false);

		await fireEvent.click(
			screen.getByRole('button', { name: /Ver permissões do perfil Analista/ })
		);

		expect(mocks.goto).toHaveBeenCalledWith('/usuarios/perfis/7/permissoes?mode=view');
	});
});
