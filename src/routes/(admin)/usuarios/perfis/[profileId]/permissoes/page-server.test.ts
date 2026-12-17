import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '$lib/types/auth';
import type { PermissionKey } from '$lib/types/permission';
import type { Profile } from '$lib/types/profile';

const mocks = vi.hoisted(() => ({
	guardAny: vi.fn(),
	has: vi.fn((key: string, user: SessionUser | null) =>
		Boolean(user?.permissions.some((permission) => permission.key === key))
	),
	listProfiles: vi.fn(),
	getProfileKeyCatalog: vi.fn()
}));

vi.mock('$app/paths', () => ({
	resolve: (route: string) => route.replace('/(admin)', '').replace('[profileId]', '')
}));

vi.mock('$lib/services/access.service', () => ({
	guardAny: mocks.guardAny,
	has: mocks.has
}));

vi.mock('$lib/services/profile.service', () => ({
	listProfiles: mocks.listProfiles,
	getProfileKeyCatalog: mocks.getProfileKeyCatalog
}));

import { load } from './+page.server';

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

function makeUser(permissions: string[]): SessionUser {
	return {
		id: 'user-1',
		name: 'Usuário Fictício',
		email: 'usuario@exemplo.br',
		avatarUrl: null,
		isRoot: false,
		mustChangePassword: false,
		permissions: permissions.map((key) => ({ key: key as PermissionKey, custody: 'all' }))
	} as SessionUser;
}

function invoke(profileId: string, user: SessionUser, search = '') {
	return load({
		params: { profileId },
		locals: { user },
		url: new URL(`http://localhost/perfis/${profileId}/permissoes${search}`),
		fetch: vi.fn()
	} as unknown as Parameters<typeof load>[0]);
}

describe('página de permissões — derivação do modo', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.listProfiles.mockResolvedValue({ ok: true, data: [profile] });
		mocks.getProfileKeyCatalog.mockResolvedValue({
			ok: true,
			data: { permissions: [], assignabilityPredicates: { triage: [], mapping: [] } }
		});
	});

	it('abre em modo de leitura para quem tem apenas profile:read', async () => {
		const result = await invoke('7', makeUser(['profile:read']));

		expect(mocks.guardAny).toHaveBeenCalledWith(
			['profile:read'],
			expect.anything(),
			'/perfis/7/permissoes'
		);
		expect(result).toMatchObject({ mode: 'view', profile });
		expect(result).not.toHaveProperty('canManage');
	});

	it('abre em modo de edição para quem tem profile:manage', async () => {
		const result = await invoke('7', makeUser(['profile:read', 'profile:manage']));

		expect(result).toMatchObject({ mode: 'edit', profile });
		expect(result).not.toHaveProperty('canManage');
	});

	it('força leitura para gestor sem dominância sobre o perfil', async () => {
		const strongerProfile: Profile = {
			...profile,
			id: '8',
			permissions: [{ key: 'user:manage' as PermissionKey, custody: 'all' }]
		};
		mocks.listProfiles.mockResolvedValue({ ok: true, data: [strongerProfile] });

		const result = await invoke('8', makeUser(['profile:read', 'profile:manage']));

		expect(result).toMatchObject({ mode: 'view', profile: strongerProfile });
	});

	it('respeita ?mode=view mesmo com profile:manage', async () => {
		const result = await invoke('7', makeUser(['profile:read', 'profile:manage']), '?mode=view');

		expect(result).toMatchObject({ mode: 'view' });
		expect(result).not.toHaveProperty('canManage');
	});

	it('abre em criação e duplicação quando profile:manage está presente', async () => {
		const manager = makeUser(['profile:read', 'profile:manage']);
		const created = await invoke('novo', manager);
		const duplicated = await invoke('novo', manager, '?duplicate=7');

		expect(created).toMatchObject({ mode: 'create', profile: null, sourceProfile: null });
		expect(duplicated).toMatchObject({ mode: 'duplicate', sourceProfile: profile });
	});

	it('redireciona leitura em /novo para a aba de perfis', async () => {
		await expect(invoke('novo', makeUser(['profile:read']))).rejects.toMatchObject({
			status: 303,
			location: '/usuarios?tab=perfis'
		});
	});

	it('redireciona id inválido para a aba de perfis', async () => {
		await expect(invoke('abc', makeUser(['profile:read']))).rejects.toMatchObject({
			status: 303,
			location: '/usuarios?tab=perfis'
		});
	});
});
