import { beforeEach, describe, expect, it, vi } from 'vitest';

const client = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock('./client', () => client);
vi.mock('$lib/mocks', () => ({ MOCK_DOMAINS: null }));

import { getQueueXlsx } from './report.api';

function fileResponse(filename: string): Response {
	return {
		headers: {
			get: (name: string) =>
				name.toLowerCase() === 'content-disposition' ? `attachment; filename="${filename}"` : null
		},
		blob: async () => new Blob(['xlsx'])
	} as unknown as Response;
}

describe('getQueueXlsx', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		client.apiFetch.mockResolvedValue(fileResponse('solicitacoes-2026-12-18.xlsx'));
	});

	it('envia todos os filtros da tela, campos e preset na query', async () => {
		await getQueueXlsx({
			search: 'diárias',
			status: 'Em triagem',
			priority: 'Alta',
			assigneeId: 'unassigned',
			department: 'Operações',
			createdFrom: '2026-12-01',
			createdTo: '2026-12-18',
			sortBy: 'priority',
			sortOrder: 'asc',
			fields: ['protocol', 'status'],
			presetId: 42
		});

		expect(client.apiFetch).toHaveBeenCalledTimes(1);
		const requestedPath = client.apiFetch.mock.calls[0][0] as string;
		const url = new URL(requestedPath, 'http://internal');

		expect(url.pathname).toBe('/reports/requests.xlsx');
		expect(Object.fromEntries(url.searchParams)).toEqual({
			search: 'diárias',
			status: 'Em triagem',
			priority: 'Alta',
			assigneeId: 'unassigned',
			department: 'Operações',
			createdFrom: '2026-12-01',
			createdTo: '2026-12-18',
			sortBy: 'priority',
			sortOrder: 'asc',
			fields: 'protocol,status',
			presetId: '42'
		});
	});

	it('lê o nome do arquivo do Content-Disposition', async () => {
		const result = await getQueueXlsx({ fields: ['protocol'] });

		expect(result.filename).toBe('solicitacoes-2026-12-18.xlsx');
		expect(client.apiFetch.mock.calls[0][0]).toBe('/reports/requests.xlsx?fields=protocol');
	});
});
