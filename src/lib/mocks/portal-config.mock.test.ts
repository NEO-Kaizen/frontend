import { describe, expect, it } from 'vitest';
import { fetchPortalConfigMock, updateStatusesMock } from './portal-config.mock';

describe('portal-config.mock — Status 19', () => {
	it('expõe o 19 no catálogo e permite renomear/desativar como status não vital', async () => {
		const original = (await fetchPortalConfigMock()).statuses;
		const duplicate = original.find((status) => status.id === 19);

		expect(duplicate).toMatchObject({
			name: 'Duplicada',
			isCore: false,
			isTerminal: true,
			triageMode: 'conclusion_only',
			mappingMode: 'none',
			isActive: true
		});

		try {
			const renamed = original.map((status) =>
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
			expect(disabledResponse.statuses.some((status) => status.id === 18)).toBe(false);
		} finally {
			await updateStatusesMock({ statuses: original });
		}
	});
});
