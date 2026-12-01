import { apiClient, apiFetch } from './client';
import { MOCK_DOMAINS } from '$lib/mocks';

import type {
	AuditHistoryDetail,
	AuditHistoryListResponse,
	AuditHistoryQuery
} from '$lib/types/audit';

const AUDIT_HISTORY_PATH = '/audit-history';
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function buildAuditParams(query: AuditHistoryQuery): URLSearchParams {
	const params = new URLSearchParams();
	for (const [key, value] of Object.entries(query)) {
		if (value !== undefined) params.set(key, String(value));
	}
	return params;
}

export async function getAuditHistoryWorkbook(
	filters: Omit<AuditHistoryQuery, 'page' | 'limit'>
): Promise<Blob> {
	const params = buildAuditParams(filters);
	params.set('format', 'xlsx');
	const response = await apiFetch(`${AUDIT_HISTORY_PATH}?${params}`, {
		headers: { Accept: XLSX_TYPE }
	});
	if (response.headers.get('content-type')?.split(';')[0] !== XLSX_TYPE) {
		throw new Error('Formato de exportação inválido.');
	}
	return response.blob();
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
