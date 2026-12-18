import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock('./client', () => ({ apiFetch }));
vi.mock('$lib/mocks', () => ({ MOCK_DOMAINS: null }));

import { getDatabaseSchemaSql } from './database-schema.api';

describe('exportação do schema SQL', () => {
	beforeEach(() => vi.clearAllMocks());

	it('faz GET autenticado pelo apiFetch, lê o nome e recebe o Blob', async () => {
		const blob = new Blob(['CREATE TABLE example;'], { type: 'application/sql' });
		const response = {
			headers: new Headers({
				'Content-Disposition': 'attachment; filename="schema-2026-12-15.sql"'
			}),
			blob: vi.fn().mockResolvedValue(blob)
		};
		apiFetch.mockResolvedValue(response);

		const result = await getDatabaseSchemaSql();

		expect(apiFetch).toHaveBeenCalledWith('/portal-config/export.sql');
		expect(result.filename).toBe('schema-2026-12-15.sql');
		expect(result.blob).toBe(blob);
		expect(response.blob).toHaveBeenCalledOnce();
	});

	it('usa um nome alternativo seguro se o header estiver ausente ou inválido', async () => {
		apiFetch.mockResolvedValueOnce(new Response('sql'));
		expect((await getDatabaseSchemaSql()).filename).toBe('schema.sql');

		apiFetch.mockResolvedValueOnce(
			new Response('sql', {
				headers: { 'Content-Disposition': 'attachment; filename="../bad.sql"' }
			})
		);
		expect((await getDatabaseSchemaSql()).filename).toBe('schema.sql');
	});
});
