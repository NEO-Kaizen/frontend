import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '$lib/types/auth';
import type { DuplicateDetectionSettings, PortalConfig } from '$lib/types/portal-config';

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
	isSlaVersionId: (value: unknown) => typeof value === 'string' && /^[1-9]\d*$/.test(value),
	parseSlaPolicyHistoryQuery: (params: URLSearchParams) => {
		const state = params.get('state');
		const page = Number(params.get('page'));
		const pageSize = Number(params.get('pageSize'));
		return {
			...(state === 'draft' || state === 'active' || state === 'superseded' ? { state } : {}),
			...(Number.isInteger(page) && page > 0 ? { page } : {}),
			...(Number.isInteger(pageSize) && pageSize > 0 && pageSize <= 100 ? { pageSize } : {})
		};
	},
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
	permissions: [{ key: 'portal_setting:manage', custody: 'global' }]
};

const PORTAL_CONFIG = {
	platformName: 'MAAT',
	solicitationMode: 'PUBLIC',
	protocolMask: 'MAAT',
	categories: [],
	statuses: [],
	prioritizationWeights: {}
} as unknown as PortalConfig;

const DUPLICATES: DuplicateDetectionSettings = {
	enabled: true,
	completedWindowMonths: 6
};

function invoke(user: SessionUser | null = USER) {
	return load({
		locals: { user },
		url: new URL('http://localhost/configuracoes'),
		fetch: vi.fn()
	} as unknown as Parameters<typeof load>[0]);
}

describe('configurações — leitura da detecção de duplicidade', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.hasAny.mockReturnValue(true);
		mocks.loadPortalConfigStrict.mockResolvedValue({ ok: true, data: PORTAL_CONFIG });
		mocks.loadDuplicateDetectionStrict.mockResolvedValue({ ok: true, data: DUPLICATES });
		mocks.loadSlaPolicyStrict.mockResolvedValue({ ok: false, error: { message: 'nope' } });
		mocks.loadSlaPolicyHistory.mockResolvedValue({
			ok: true,
			data: { items: [], page: 1, pageSize: 20, total: 0, totalPages: 1 }
		});
	});

	it('carrega a seção para quem tem a chave de leitura', async () => {
		const result = await invoke();
		expect(result).toMatchObject({ isAdministrator: true });

		expect(mocks.hasAny).toHaveBeenCalledWith(
			['portal_setting:read', 'portal_setting:manage'],
			USER
		);
		expect(mocks.loadDuplicateDetectionStrict).toHaveBeenCalled();
		expect(result).toMatchObject({
			portalConfig: PORTAL_CONFIG,
			portalConfigLoadError: null,
			duplicateDetection: DUPLICATES,
			duplicateDetectionLoadError: null
		});
	});

	it('não carrega a seção sem a chave e não mostra o card', async () => {
		mocks.hasAny.mockReturnValue(false);

		const result = await invoke({ ...USER, permissions: [] });

		expect(mocks.loadDuplicateDetectionStrict).not.toHaveBeenCalled();
		expect(result).toMatchObject({
			isAdministrator: true,
			duplicateDetection: null,
			duplicateDetectionLoadError: null
		});
	});

	it('marca perfis personalizados com permissão de configuração como não Administrador', async () => {
		mocks.hasAny.mockReturnValue(true);
		const result = await load({
			locals: {
				user: {
					...USER,
					profile: { id: 'custom-1', name: 'Administrador', isRoot: false }
				}
			},
			url: new URL('http://localhost/configuracoes'),
			fetch: vi.fn()
		} as unknown as Parameters<typeof load>[0]);

		expect(result).toMatchObject({ isAdministrator: false });
	});

	it('não marca o Visualizador como Administrador, mesmo com permissão de configuração', async () => {
		const result = await load({
			locals: {
				user: {
					...USER,
					profile: { id: '4', name: 'Visualizador', isRoot: false }
				}
			},
			url: new URL('http://localhost/configuracoes'),
			fetch: vi.fn()
		} as unknown as Parameters<typeof load>[0]);

		expect(result).toMatchObject({ isAdministrator: false });
	});

	it('propaga a falha da seção sem derrubar a configuração pública', async () => {
		mocks.loadDuplicateDetectionStrict.mockResolvedValue({
			ok: false,
			error: { status: 500, message: 'Falha na seção.' }
		});

		const result = await invoke();

		expect(result).toMatchObject({
			portalConfig: PORTAL_CONFIG,
			duplicateDetection: null,
			duplicateDetectionLoadError: { status: 500, message: 'Falha na seção.' }
		});
	});
});
