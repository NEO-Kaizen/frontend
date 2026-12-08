import { apiClient, apiFetch } from './client';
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

export async function listAuditHistory(
	query: AuditHistoryQuery,
	fetchImpl?: typeof fetch
): Promise<AuditHistoryListResponse> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.auditHistory) {
		const { listAuditHistoryMock } = await import('$lib/mocks/audit-history.mock');
		return listAuditHistoryMock(query);
	}

	const params = new URLSearchParams();

	if (query.page !== undefined) {
		params.set('page', String(query.page));
	}

	if (query.limit !== undefined) {
		params.set('limit', String(query.limit));
	}

	if (query.entityType) {
		params.set('entityType', query.entityType);
	}

	const queryString = params.toString();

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

	const params = new URLSearchParams();

	if (query.entityType) {
		params.set('entityType', query.entityType);
	}

	if (query.actorId !== undefined) {
		params.set('actorId', String(query.actorId));
	}

	if (query.fields && query.fields.length > 0) {
		params.set('fields', query.fields.join(','));
	}

	if (query.presetId !== undefined) {
		params.set('presetId', String(query.presetId));
	}

	const queryString = params.toString();
	const response = await apiFetch(
		queryString ? `${AUDIT_EXPORT_PATH}?${queryString}` : AUDIT_EXPORT_PATH
	);

	const disposition = response.headers.get('content-disposition');
	const match = disposition?.match(/filename="([^"]+)"/i);

	return {
		blob: await response.blob(),
		filename: match?.[1] ?? FALLBACK_EXPORT_FILENAME
	};
}
