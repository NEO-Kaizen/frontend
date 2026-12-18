import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PortalCategory, PortalStatus } from '$lib/types/portal-config';
import {
	saveCategories,
	saveStatuses,
	loadDuplicateDetectionStrict,
	loadPortalConfigStrict,
	saveDuplicateDetection
} from './portal-config.service';
import { DEFAULT_PORTAL_CONFIG } from './portal-defaults';

const mocks = vi.hoisted(() => ({
	fetchPortalConfig: vi.fn(),
	fetchDuplicateDetection: vi.fn(),
	updateAccess: vi.fn(),
	updateAssets: vi.fn(),
	updateCategories: vi.fn(),
	updateDuplicateDetection: vi.fn(),
	updateIdentity: vi.fn(),
	updatePrioritizationWeights: vi.fn(),
	updateStatuses: vi.fn(),
	updateTheme: vi.fn()
}));

vi.mock('$lib/config/portal-config.api', () => mocks);
vi.mock('$lib/utils/api-assets', () => ({
	resolveApiAssetUrl: (url: string | null | undefined) => url ?? ''
}));

const CATEGORY: PortalCategory = {
	id: 1,
	name: 'Automação',
	description: 'Automação de atividades manuais repetitivas',
	isActive: true,
	isPubliclyListable: false
};

function statuses(): PortalStatus[] {
	return structuredClone(DEFAULT_PORTAL_CONFIG.statuses);
}

describe('portal-config.service — allowlists e duplicidade', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('envia isPubliclyListable no PATCH de categorias', async () => {
		mocks.updateCategories.mockResolvedValue({ categories: [CATEGORY] });

		const result = await saveCategories({ categories: [CATEGORY] });

		expect(result.ok).toBe(true);
		expect(mocks.updateCategories).toHaveBeenCalledWith({ categories: [CATEGORY] });
	});

	it('envia isDuplicateCorpusEligible no PATCH de status', async () => {
		const payload = statuses();
		mocks.updateStatuses.mockResolvedValue({ statuses: payload });

		const result = await saveStatuses({ statuses: payload }, { statuses: payload });

		expect(result.ok).toBe(true);
		const sent = mocks.updateStatuses.mock.calls[0][0] as {
			statuses: Array<Record<string, unknown>>;
		};
		expect(sent.statuses[0]).toMatchObject({ isDuplicateCorpusEligible: true });
	});

	it('preserva o 19 restaurado com nome customizado vindo do backend sem recriar o 18', async () => {
		const restored = {
			id: 19,
			name: 'Duplicada da casa',
			isCore: false,
			isPublic: false,
			isTerminal: true,
			isPaused: false,
			isDuplicateCorpusEligible: false,
			triageMode: 'conclusion_only' as const,
			mappingMode: 'none' as const,
			isRestricted: false,
			tone: 'neutral' as const,
			isActive: true
		};
		mocks.fetchPortalConfig.mockResolvedValue({
			...DEFAULT_PORTAL_CONFIG,
			statuses: [...statuses().filter((status) => status.id !== 19), restored]
		});

		const result = await loadPortalConfigStrict();

		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.data.statuses.map((status) => status.id)).toEqual([
			1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 19
		]);
		expect(result.data.statuses.find((status) => status.id === 19)).toEqual(restored);
	});

	it('salva o 19 renomeado e desativado sem tratá-lo como status vital', async () => {
		const pristine = statuses();
		const payload = pristine.map((status) =>
			status.id === 19 ? { ...status, name: 'Duplicada revisada', isActive: false } : status
		);
		mocks.updateStatuses.mockResolvedValue({ statuses: payload });

		const result = await saveStatuses({ statuses: payload }, { statuses: pristine });

		expect(result.ok).toBe(true);
		const sent = mocks.updateStatuses.mock.calls[0][0] as { statuses: PortalStatus[] };
		expect(sent.statuses.find((status) => status.id === 19)).toMatchObject({
			name: 'Duplicada revisada',
			isActive: false,
			isCore: false,
			isTerminal: true,
			triageMode: 'conclusion_only',
			mappingMode: 'none'
		});
		expect(sent.statuses.some((status) => status.id === 18)).toBe(false);
	});

	it('respeita o limite de 50 status com o 19 incluído e cai nos defaults acima disso', async () => {
		const base = statuses();
		const extras: PortalStatus[] = Array.from({ length: 32 }, (_, index) => ({
			id: 20 + index,
			name: `Status extra ${index + 1}`,
			isCore: false,
			isPublic: false,
			isTerminal: false,
			isPaused: false,
			isDuplicateCorpusEligible: true,
			triageMode: 'none',
			mappingMode: 'none',
			isRestricted: false,
			tone: 'neutral',
			isActive: true
		}));
		const atLimit = [...base, ...extras];
		expect(atLimit).toHaveLength(50);

		mocks.fetchPortalConfig.mockResolvedValue({ ...DEFAULT_PORTAL_CONFIG, statuses: atLimit });
		const accepted = await loadPortalConfigStrict();
		expect(accepted.ok).toBe(true);
		if (accepted.ok) {
			expect(accepted.data.statuses).toHaveLength(50);
			expect(accepted.data.statuses.some((status) => status.id === 19)).toBe(true);
		}

		mocks.fetchPortalConfig.mockResolvedValue({
			...DEFAULT_PORTAL_CONFIG,
			statuses: [...atLimit, { ...extras[0], id: 52, name: 'Status extra 33' }]
		});
		const rejected = await loadPortalConfigStrict();
		expect(rejected.ok).toBe(true);
		if (rejected.ok) {
			expect(rejected.data.statuses).toEqual(DEFAULT_PORTAL_CONFIG.statuses);
		}
	});

	it('lê a configuração de duplicidade válida', async () => {
		mocks.fetchDuplicateDetection.mockResolvedValue({
			enabled: true,
			completedWindowMonths: 9
		});

		const result = await loadDuplicateDetectionStrict();

		expect(result).toEqual({
			ok: true,
			data: { enabled: true, completedWindowMonths: 9 }
		});
	});

	it('rejeita uma resposta inválida em vez de mascarar com defaults', async () => {
		mocks.fetchDuplicateDetection.mockResolvedValue({
			enabled: true,
			completedWindowMonths: 37
		});

		const result = await loadDuplicateDetectionStrict();

		expect(result).toEqual({
			ok: false,
			error: { message: 'Resposta inválida da configuração de duplicidade.' }
		});
	});

	it('salva a configuração de duplicidade normalizada', async () => {
		mocks.updateDuplicateDetection.mockImplementation(async (payload) => payload);

		const result = await saveDuplicateDetection({
			enabled: false,
			completedWindowMonths: 12
		});

		expect(result).toEqual({
			ok: true,
			data: { enabled: false, completedWindowMonths: 12 }
		});
		expect(mocks.updateDuplicateDetection).toHaveBeenCalledWith({
			enabled: false,
			completedWindowMonths: 12
		});
	});
});
