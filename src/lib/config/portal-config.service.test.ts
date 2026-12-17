import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PortalCategory, PortalStatus } from '$lib/types/portal-config';
import {
	saveCategories,
	saveStatuses,
	loadDuplicateDetectionStrict,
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
