import { getDatabaseSchemaSql } from '$lib/api/database-schema.api';
import { ApiError, type Result } from '$lib/types/result';
import type { SchemaSqlDownload } from '$lib/types/database-schema';

export async function exportDatabaseSchema(): Promise<Result<SchemaSqlDownload>> {
	try {
		return { ok: true, data: await getDatabaseSchemaSql() };
	} catch (error) {
		if (error instanceof ApiError) {
			const message =
				error.status === 401
					? 'Sua sessão expirou. Entre novamente para exportar o schema.'
					: error.status === 403
						? 'Seu perfil não pode exportar o schema do banco de dados.'
						: error.status === 500
							? 'Não foi possível gerar o arquivo SQL. Tente novamente mais tarde.'
							: 'Não foi possível exportar o schema do banco de dados.';

			return { ok: false, error: { status: error.status, message } };
		}

		return {
			ok: false,
			error: { message: 'Não foi possível conectar ao servidor para exportar o schema.' }
		};
	}
}
