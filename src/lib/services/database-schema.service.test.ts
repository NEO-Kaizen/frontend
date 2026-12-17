import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '$lib/types/result';

const getDatabaseSchemaSql = vi.hoisted(() => vi.fn());
vi.mock('$lib/api/database-schema.api', () => ({ getDatabaseSchemaSql }));

import { exportDatabaseSchema } from './database-schema.service';

describe('exportDatabaseSchema', () => {
	beforeEach(() => vi.clearAllMocks());

	it.each([
		[401, 'Sua sessão expirou. Entre novamente para exportar o schema.'],
		[403, 'Seu perfil não pode exportar o schema do banco de dados.'],
		[500, 'Não foi possível gerar o arquivo SQL. Tente novamente mais tarde.']
	])('trata HTTP %i', async (status, message) => {
		getDatabaseSchemaSql.mockRejectedValueOnce(new ApiError(status, 'erro'));
		expect(await exportDatabaseSchema()).toEqual({
			ok: false,
			error: { status, message }
		});
	});
});
