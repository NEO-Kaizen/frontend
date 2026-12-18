import { describe, expect, it } from 'vitest';
import type { PortalStatus } from '$lib/types/portal-config';
import { fetchPortalConfigMock, updateStatusesMock } from './portal-config.mock';

describe('portal-config.mock — Status 19', () => {
	it('expõe o 19 no catálogo e permite renomear/desativar como status não vital', async () => {
		const originalStatuses = (await fetchPortalConfigMock()).statuses;

		expect(originalStatuses.some((status) => status.id === 19)).toBe(true);

		try {
			const renamed = originalStatuses.map((status) =>
				status.id === 19 ? { ...status, name: 'Demanda repetida' } : status
			);
			const renamedResponse = await updateStatusesMock({ statuses: renamed });
			expect(renamedResponse.statuses.find((status) => status.id === 19)?.name).toBe(
				'Demanda repetida'
			);

			const disabled = renamed.map((status) =>
				status.id === 19 ? { ...status, isActive: false } : status
			);
			const disabledResponse = await updateStatusesMock({ statuses: disabled });
			expect(disabledResponse.statuses.find((status) => status.id === 19)).toMatchObject({
				name: 'Demanda repetida',
				isActive: false
			});
		} finally {
			await updateStatusesMock({ statuses: originalStatuses });
		}
	});

	it('recusa catálogo acima de 50 status mesmo com o 19 incluído', async () => {
		const originalStatuses = (await fetchPortalConfigMock()).statuses;
		const extras: PortalStatus[] = Array.from({ length: 33 }, (_, index) => ({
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

		expect(() => updateStatusesMock({ statuses: [...originalStatuses, ...extras] })).toThrow(
			/A lista de status deve ter entre 1 e 50 itens/
		);
	});
});
