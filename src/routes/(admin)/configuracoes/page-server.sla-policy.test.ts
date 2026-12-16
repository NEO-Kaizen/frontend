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
	loadSlaPolicyHistory: vi.fn(),
	loadSlaPolicyVersionDetail: vi.fn()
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
	loadSlaPolicyHistory: mocks.loadSlaPolicyHistory,
	loadSlaPolicyVersionDetail: mocks.loadSlaPolicyVersionDetail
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

function invoke(user: SessionUser | null = USER, search = '') {
	return load({
		locals: { user },
		url: new URL(`http://localhost/configuracoes${search}`),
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

	it('repassa filtro e paginação válidos para o histórico', async () => {
		await invoke(USER, '?state=draft&page=2&pageSize=10');
		expect(mocks.loadSlaPolicyHistory).toHaveBeenCalledWith(
			{ state: 'draft', page: 2, pageSize: 10 },
			expect.any(Function)
		);
	});

	it('descarta filtro e paginação inválidos', async () => {
		await invoke(USER, '?state=inexistente&page=0&pageSize=1000');
		expect(mocks.loadSlaPolicyHistory).toHaveBeenCalledWith({}, expect.any(Function));
	});

	it('carrega o detalhe da versão solicitada', async () => {
		mocks.loadSlaPolicyVersionDetail.mockResolvedValue({ ok: true, data: SLA_POLICY });
		const result = await invoke(USER, '?versao=7');
		expect(mocks.loadSlaPolicyVersionDetail).toHaveBeenCalledWith('7', expect.any(Function));
		expect(result).toMatchObject({
			slaPolicyVersionDetail: SLA_POLICY,
			slaPolicyVersionDetailError: null
		});
	});

	it('não busca detalhe com id inválido e devolve mensagem amigável', async () => {
		const result = await invoke(USER, '?versao=abc');
		expect(mocks.loadSlaPolicyVersionDetail).not.toHaveBeenCalled();
		expect(result).toMatchObject({
			slaPolicyVersionDetail: null,
			slaPolicyVersionDetailError: { message: 'Identificador de versão inválido.' }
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
