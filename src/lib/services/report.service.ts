import { getQueueXlsx } from '$lib/api/report.api';
import { toResult } from '$lib/utils/api-error';
import { resolveExportError } from '$lib/utils/export-errors';
import type { ExportDownload, QueueExportQuery } from '$lib/types/export';
import type { Result } from '$lib/types/result';

export function exportQueueXlsx(query: QueueExportQuery): Promise<Result<ExportDownload>> {
	return toResult(
		getQueueXlsx(query),
		(error) =>
			resolveExportError(
				error,
				'Seu perfil não possui permissão para exportar a fila.',
				'Não foi possível exportar a fila centralizada.'
			),
		'Não foi possível conectar ao servidor para gerar o Excel.'
	);
}
