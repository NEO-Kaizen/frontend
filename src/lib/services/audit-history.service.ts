import {
	getAuditHistoryDetail as getAuditHistoryDetailApi,
	getAuditLogsXlsx,
	listAuditHistory as listAuditHistoryApi
} from '$lib/api/audit-history.api';

import { ApiError, type Result } from '$lib/types/result';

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

export async function exportAuditLogsXlsx(
	query: AuditLogExportQuery
): Promise<Result<ExportDownload>> {
	try {
		return { ok: true, data: await getAuditLogsXlsx(query) };
	} catch (error) {
		if (error instanceof ApiError) {
			return {
				ok: false,
				error: { status: error.status, message: resolveExportError(error) }
			};
		}

		return {
			ok: false,
			error: { message: 'Não foi possível conectar ao servidor para gerar o Excel.' }
		};
	}
}

function resolveExportError(error: ApiError): string {
	switch (error.status) {
		case 400:
			return error.message;
		case 403:
			return 'Seu perfil não possui permissão para exportar o histórico de logs.';
		case 404:
			return 'Preset não encontrado. Atualize a lista e tente novamente.';
		default:
			return 'Não foi possível exportar o histórico de logs.';
	}
}
