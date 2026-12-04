import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DuplicateAlertItem, DuplicateCheckResponse } from '$lib/types/duplicate';
import type { DemandBlock } from '$lib/types/request';

const api = vi.hoisted(() => ({
	checkDuplicates: vi.fn()
}));

vi.mock('$lib/api/duplicate.api', () => api);

import { checkDemandDuplicates } from './duplicate.service';

const demand: DemandBlock = {
	title: 'Automatizar conciliação bancária',
	category: 'Automação',
	processName: 'Conciliação bancária mensal',
	requestType: 'Automação',
	description: 'Conferência de extratos.',
	problem: 'Retrabalho no fechamento.',
	justification: 'Ganhar eficiência.',
	expectedResult: 'Conciliação automática.'
};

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

function response(
	confidence: DuplicateCheckResponse['confidence'],
	items: DuplicateAlertItem[]
): DuplicateCheckResponse {
	return { confidence, items };
}

describe('checkDemandDuplicates', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('limita a alta a três itens', async () => {
		api.checkDuplicates.mockResolvedValue(response('high', [1, 2, 3, 4].map(item)));

		const outcome = await checkDemandDuplicates(demand);

		expect(outcome).toMatchObject({ action: 'block' });
		if (outcome.action === 'block') expect(outcome.items).toHaveLength(3);
	});

	it('limita a média a cinco itens', async () => {
		api.checkDuplicates.mockResolvedValue(response('medium', [1, 2, 3, 4, 5, 6].map(item)));

		const outcome = await checkDemandDuplicates(demand);

		expect(outcome).toMatchObject({ action: 'warn' });
		if (outcome.action === 'warn') expect(outcome.items).toHaveLength(5);
	});

	it('memoiza a resposta sem resultados', async () => {
		api.checkDuplicates.mockResolvedValue(response('none', []));

		await expect(checkDemandDuplicates(demand)).resolves.toEqual({
			action: 'allow',
			shouldMemoize: true
		});
	});

	it('degrada erro de rede para allow sem memoizar', async () => {
		api.checkDuplicates.mockRejectedValue(new Error('network'));

		await expect(checkDemandDuplicates(demand)).resolves.toEqual({
			action: 'allow',
			shouldMemoize: false
		});
	});

	it('degrada item fora do contrato para allow sem memoizar', async () => {
		api.checkDuplicates.mockResolvedValue({
			confidence: 'high',
			items: [{ ...item(1), period: '2026-Q9' }]
		});

		await expect(checkDemandDuplicates(demand)).resolves.toEqual({
			action: 'allow',
			shouldMemoize: false
		});
	});
});
