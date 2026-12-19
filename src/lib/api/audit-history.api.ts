import { apiClient } from './client';
import { fetchExportDownload } from './export-download';
import { MOCK_DOMAINS } from '$lib/mocks';

import type {
	AuditHistoryDetail,
	AuditHistoryListResponse,
	AuditHistoryQuery
} from '$lib/types/audit';
import type { AuditLogExportQuery, ExportDownload } from '$lib/types/export';

const AUDIT_HISTORY_PATH = '/audit-history';
const AUDIT_EXPORT_PATH = '/audit-history/export.xlsx';
const FALLBACK_EXPORT_FILENAME = 'audit-logs.xlsx';

// Só envia o que está preenchido: o backend rejeita chaves desconhecidas e
// valores vazios em datas.
function buildAuditParams(query: object): URLSearchParams {
	const params = new URLSearchParams();
	for (const [key, value] of Object.entries(query)) {
		if (value !== undefined && value !== '') params.set(key, String(value));
	}
	return params;
}

export async function listAuditHistory(
	query: AuditHistoryQuery,
	fetchImpl?: typeof fetch
): Promise<AuditHistoryListResponse> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.auditHistory) {
		const { listAuditHistoryMock } = await import('$lib/mocks/audit-history.mock');
		return listAuditHistoryMock(query);
	}

	const queryString = buildAuditParams(query).toString();

	return apiClient<AuditHistoryListResponse>(
		queryString ? `${AUDIT_HISTORY_PATH}?${queryString}` : AUDIT_HISTORY_PATH,
		{},
		fetchImpl
	);
}

export async function getAuditHistoryDetail(
	id: number,
	fetchImpl?: typeof fetch
): Promise<AuditHistoryDetail> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.auditHistory) {
		const { getAuditHistoryDetailMock } = await import('$lib/mocks/audit-history.mock');
		return getAuditHistoryDetailMock(id);
	}

	return apiClient<AuditHistoryDetail>(`${AUDIT_HISTORY_PATH}/${id}`, {}, fetchImpl);
}

export async function getAuditLogsXlsx(query: AuditLogExportQuery): Promise<ExportDownload> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.auditHistory) {
		const { exportAuditLogsXlsxMock } = await import('$lib/mocks/audit-history.mock');
		return exportAuditLogsXlsxMock(query);
	}

	const { fields, presetId, ...filters } = query;
	const params = buildAuditParams(filters);

	if (fields && fields.length > 0) {
		params.set('fields', fields.join(','));
	}

	if (presetId !== undefined) {
		params.set('presetId', String(presetId));
	}

	return fetchExportDownload(AUDIT_EXPORT_PATH, params, FALLBACK_EXPORT_FILENAME);
}
