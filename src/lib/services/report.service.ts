import { getQueueCsv, getQueueXlsx } from '$lib/api/report.api';
import type { ExportDownload, QueueExportQuery } from '$lib/types/export';
import type { QueueFilterQuery } from '$lib/types/queue';
import type { QueueCsvDownload } from '$lib/types/report';
import { ApiError, type Result } from '$lib/types/result';

function resolveExportError(error: ApiError, fallback: string): string {
	switch (error.status) {
		case 400:
			return error.message;
		case 403:
			return 'Seu perfil não possui permissão para exportar a fila.';
		case 404:
			return 'Preset não encontrado. Atualize a lista e tente novamente.';
		default:
			return fallback;
	}
}

export async function exportQueueCsv(filters: QueueFilterQuery): Promise<Result<QueueCsvDownload>> {
	try {
		return { ok: true, data: await getQueueCsv(filters) };
	} catch (error) {
		if (error instanceof ApiError) {
			return {
				ok: false,
				error: {
					status: error.status,
					message:
						error.status === 403
							? 'Seu perfil não possui permissão para exportar a fila.'
							: 'Não foi possível exportar a fila centralizada.'
				}
			};
		}

		return {
			ok: false,
			error: { message: 'Não foi possível conectar ao servidor para gerar o CSV.' }
		};
	}
}

export async function exportQueueXlsx(query: QueueExportQuery): Promise<Result<ExportDownload>> {
	try {
		return { ok: true, data: await getQueueXlsx(query) };
	} catch (error) {
		if (error instanceof ApiError) {
			return {
				ok: false,
				error: {
					status: error.status,
					message: resolveExportError(error, 'Não foi possível exportar a fila centralizada.')
				}
			};
		}

		return {
			ok: false,
			error: { message: 'Não foi possível conectar ao servidor para gerar o Excel.' }
		};
	}
}
