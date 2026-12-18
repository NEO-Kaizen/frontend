import {
	getAuditHistoryDetail as getAuditHistoryDetailApi,
	getAuditLogsXlsx,
	listAuditHistory as listAuditHistoryApi
} from '$lib/api/audit-history.api';

import { ApiError, type Result } from '$lib/types/result';
import { toResult } from '$lib/utils/api-error';
import { resolveExportError } from '$lib/utils/export-errors';

import type {
	AuditHistoryDetail,
	AuditHistoryListResponse,
	AuditHistoryQuery
} from '$lib/types/audit';
import type { AuditLogExportQuery, ExportDownload } from '$lib/types/export';

export async function listAuditHistory(
	query: AuditHistoryQuery,
	fetchImpl?: typeof fetch
): Promise<Result<AuditHistoryListResponse>> {
	try {
		return { ok: true, data: await listAuditHistoryApi(query, fetchImpl) };
	} catch (error) {
		return { ok: false, error: toError(error) };
	}
}

export async function getAuditHistoryDetail(
	id: number,
	fetchImpl?: typeof fetch
): Promise<Result<AuditHistoryDetail>> {
	try {
		return { ok: true, data: await getAuditHistoryDetailApi(id, fetchImpl) };
	} catch (error) {
		return { ok: false, error: toError(error) };
	}
}

function toError(error: unknown): { status?: number; message: string } {
	if (error instanceof ApiError) {
		return { status: error.status, message: error.message };
	}

	return { message: 'Não foi possível conectar ao servidor.' };
}

export function exportAuditLogsXlsx(query: AuditLogExportQuery): Promise<Result<ExportDownload>> {
	return toResult(
		getAuditLogsXlsx(query),
		(error) =>
			resolveExportError(
				error,
				'Seu perfil não possui permissão para exportar o histórico de logs.',
				'Não foi possível exportar o histórico de logs.'
			),
		'Não foi possível conectar ao servidor para gerar o Excel.'
	);
}
