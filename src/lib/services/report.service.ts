import { getQueueXlsx } from '$lib/api/report.api';
import { resolveExportError } from '$lib/utils/export-errors';
import type { ExportDownload, QueueExportQuery } from '$lib/types/export';
import { ApiError, type Result } from '$lib/types/result';

export async function exportQueueXlsx(query: QueueExportQuery): Promise<Result<ExportDownload>> {
	try {
		return { ok: true, data: await getQueueXlsx(query) };
	} catch (error) {
		if (error instanceof ApiError) {
			return {
				ok: false,
				error: {
					status: error.status,
					message: resolveExportError(
						error,
						'Seu perfil não possui permissão para exportar a fila.',
						'Não foi possível exportar a fila centralizada.'
					)
				}
			};
		}

		return {
			ok: false,
			error: { message: 'Não foi possível conectar ao servidor para gerar o Excel.' }
		};
	}
}
