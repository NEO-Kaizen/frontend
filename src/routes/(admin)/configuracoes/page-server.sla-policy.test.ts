import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '$lib/types/auth';
import type { DuplicateDetectionSettings, PortalConfig } from '$lib/types/portal-config';
import type { SlaPolicyView } from '$lib/types/sla-policy';

const mocks = vi.hoisted(() => ({
	guardAny: vi.fn(),
	hasAny: vi.fn(),
	loadPortalConfigStrict: vi.fn(),
	loadDuplicateDetectionStrict: vi.fn(),
	loadSlaPolicyStrict: vi.fn(),
	loadSlaPolicyHistory: vi.fn()
}));

vi.mock('$lib/services/access.service', () => ({
	guardAny: mocks.guardAny,
	hasAny: mocks.hasAny
}));

vi.mock('$lib/config/portal-config.service', () => ({
	loadPortalConfigStrict: mocks.loadPortalConfigStrict,
	loadDuplicateDetectionStrict: mocks.loadDuplicateDetectionStrict
}));

vi.mock('$lib/config/sla-policy.service', () => ({
	loadSlaPolicyStrict: mocks.loadSlaPolicyStrict,
	loadSlaPolicyHistory: mocks.loadSlaPolicyHistory
}));

import { load } from './+page.server';

const USER: SessionUser = {
	id: 'user-1',
	name: 'Pessoa Fictícia',
	email: 'pessoa@exemplo.invalid',
	avatarUrl: null,
	profile: { id: '3', name: 'Administrador', isRoot: false },
	isRoot: false,
	mustChangePassword: false,
	permissions: [
		{ key: 'portal_setting:manage', custody: 'global' },
		{ key: 'sla_policy:read', custody: 'global' }
	]
};

const PORTAL_CONFIG = { platformName: 'MAAT' } as unknown as PortalConfig;
const DUPLICATES: DuplicateDetectionSettings = { enabled: true, completedWindowMonths: 6 };
const SLA_POLICY = { id: '7', status: 'active' } as SlaPolicyView;

function invoke(user: SessionUser | null = USER) {
	return load({
		locals: { user },
		url: new URL('http://localhost/configuracoes'),
		fetch: vi.fn()
	} as unknown as Parameters<typeof load>[0]);
}

describe('configurações — leitura da política de SLA', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.hasAny.mockImplementation(
			(keys: string[]) => keys.includes('portal_setting:read') || keys.includes('sla_policy:read')
		);
		mocks.loadPortalConfigStrict.mockResolvedValue({ ok: true, data: PORTAL_CONFIG });
		mocks.loadDuplicateDetectionStrict.mockResolvedValue({ ok: true, data: DUPLICATES });
		mocks.loadSlaPolicyStrict.mockResolvedValue({ ok: true, data: SLA_POLICY });
		mocks.loadSlaPolicyHistory.mockResolvedValue({
			ok: true,
			data: { items: [], page: 1, pageSize: 20, total: 0, totalPages: 1 }
		});
	});

	it('carrega a política quando há permissão de leitura', async () => {
		const result = await invoke();
		expect(mocks.loadSlaPolicyStrict).toHaveBeenCalled();
		expect(result).toMatchObject({ slaPolicy: SLA_POLICY, slaPolicyLoadError: null });
	});

	it('não carrega a política sem a chave', async () => {
		mocks.hasAny.mockImplementation((keys: string[]) => keys.includes('portal_setting:read'));
		const result = await invoke({
			...USER,
			permissions: [{ key: 'portal_setting:manage', custody: 'global' }]
		});
		expect(mocks.loadSlaPolicyStrict).not.toHaveBeenCalled();
		expect(result).toMatchObject({ slaPolicy: null, slaPolicyLoadError: null });
	});

	it('propaga erro amigável sem derrubar config', async () => {
		mocks.loadSlaPolicyStrict.mockResolvedValue({
			ok: false,
			error: {
				status: 404,
				code: 'sla_policy_no_active_version',
				message: 'Nenhuma versão vigente da política de SLA foi encontrada.'
			}
		});
		const result = await invoke();
		expect(result).toMatchObject({
			portalConfig: PORTAL_CONFIG,
			slaPolicy: null,
			slaPolicyLoadError: { code: 'sla_policy_no_active_version' }
		});
	});

	it('não busca a config do portal para perfil com apenas leitura de SLA', async () => {
		mocks.hasAny.mockImplementation((keys: string[]) => keys.includes('sla_policy:read'));
		const result = await invoke({
			...USER,
			permissions: [{ key: 'sla_policy:read', custody: 'global' }]
		});
		expect(mocks.loadPortalConfigStrict).not.toHaveBeenCalled();
		expect(mocks.loadDuplicateDetectionStrict).not.toHaveBeenCalled();
		expect(mocks.loadSlaPolicyStrict).toHaveBeenCalled();
		expect(result).not.toHaveProperty('portalConfigLoadError');
	});
});
