import { beforeEach, describe, expect, it, vi } from 'vitest';

const client = vi.hoisted(() => ({ apiClient: vi.fn(), apiFetch: vi.fn() }));
vi.mock('./client', () => client);
vi.mock('$lib/mocks', () => ({ MOCK_DOMAINS: null }));

import { getAuditLogsXlsx } from './audit-history.api';

function fileResponse(filename: string): Response {
	return {
		headers: {
			get: (name: string) =>
				name.toLowerCase() === 'content-disposition' ? `attachment; filename="${filename}"` : null
		},
		blob: async () => new Blob(['xlsx'])
	} as unknown as Response;
}

describe('getAuditLogsXlsx', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		client.apiFetch.mockResolvedValue(fileResponse('audit-logs-2026-12-18.xlsx'));
	});

	it('envia filtros, campos e preset na query', async () => {
		await getAuditLogsXlsx({
			entityType: 'request',
			actorId: 102,
			fields: ['audit_id', 'action_type'],
			presetId: 7
		});

		expect(client.apiFetch).toHaveBeenCalledTimes(1);
		const requestedPath = client.apiFetch.mock.calls[0][0] as string;
		const url = new URL(requestedPath, 'http://internal');

		expect(url.pathname).toBe('/audit-history/export.xlsx');
		expect(Object.fromEntries(url.searchParams)).toEqual({
			entityType: 'request',
			actorId: '102',
			fields: 'audit_id,action_type',
			presetId: '7'
		});
	});

	it('lê o nome do arquivo do Content-Disposition', async () => {
		const result = await getAuditLogsXlsx({ fields: ['audit_id'] });

		expect(result.filename).toBe('audit-logs-2026-12-18.xlsx');
		expect(client.apiFetch.mock.calls[0][0]).toBe('/audit-history/export.xlsx?fields=audit_id');
	});
});
