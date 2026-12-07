import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DuplicateAlertItem } from '$lib/types/duplicate';

const api = vi.hoisted(() => ({
	getTrackingDuplicates: vi.fn()
}));

vi.mock('$lib/api/duplicate.api', () => api);

import { getRelatedTrackingRequests } from './tracking-duplicates.service';

function item(index: number): DuplicateAlertItem {
	return {
		publicId: `public-${index}`,
		title: `Solicitação ${index}`,
		summary: `Resumo ${index}`,
		category: 'Automação',
		status: 'Concluída',
		period: '2026-Q4'
	};
}

describe('getRelatedTrackingRequests', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('retorna no máximo três itens quando a confiança é alta', async () => {
		api.getTrackingDuplicates.mockResolvedValue({
			confidence: 'high',
			items: [1, 2, 3, 4].map(item)
		});

		const result = await getRelatedTrackingRequests('MAAT-1234', null);

		expect(result.map((entry) => entry.publicId)).toEqual(['public-1', 'public-2', 'public-3']);
	});

	it('oculta a seção quando a confiança é none', async () => {
		api.getTrackingDuplicates.mockResolvedValue({ confidence: 'none', items: [] });

		await expect(getRelatedTrackingRequests('MAAT-1234', null)).resolves.toEqual([]);
	});

	it('oculta a seção quando a confiança é média inesperada', async () => {
		api.getTrackingDuplicates.mockResolvedValue({
			confidence: 'medium',
			items: [item(1)]
		});

		await expect(getRelatedTrackingRequests('MAAT-1234', null)).resolves.toEqual([]);
	});

	it('oculta a seção quando há item fora do contrato', async () => {
		api.getTrackingDuplicates.mockResolvedValue({
			confidence: 'high',
			items: [item(1), { ...item(2), period: '2026-Q9' }]
		});

		await expect(getRelatedTrackingRequests('MAAT-1234', null)).resolves.toEqual([]);
	});

	it('oculta a seção quando a API falha', async () => {
		api.getTrackingDuplicates.mockRejectedValue(new Error('network'));

		await expect(getRelatedTrackingRequests('MAAT-1234', null)).resolves.toEqual([]);
	});
});
