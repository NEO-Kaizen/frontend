import { apiClient, apiFetch } from './client';
import { MOCK_DOMAINS } from '$lib/mocks';
import type { FileDownload } from '$lib/types/attachment';
import { readDownloadFilename } from '$lib/utils/download';
import type {
	SlaReportFileFormat,
	SlaReportQuery,
	SlaReportRequestsQuery
} from '$lib/types/sla-report';

// Contrato RF15 (#373): relatório, lista completa por linha e exportação. Respostas cruas — a
// validação do payload fica no service.

const SLA_REPORT_PATH = '/reports/sla';
const SLA_REPORT_REQUESTS_PATH = '/reports/sla/requests';
const FALLBACK_FILENAME = 'relatorio-sla';

function withQuery(path: string, query: SlaReportQuery): string {
	const params = new URLSearchParams();
	if (query.from) params.set('from', query.from);
	if (query.to) params.set('to', query.to);
	if (query.categoryId) params.set('categoryId', query.categoryId);
	if (query.priorityId) params.set('priorityId', query.priorityId);

	const queryString = params.toString();
	return queryString ? `${path}?${queryString}` : path;
}

export async function getSlaReport(
	query: SlaReportQuery,
	fetchImpl?: typeof fetch
): Promise<unknown> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.slaReport) {
		const { getSlaReportMock } = await import('$lib/mocks/sla-report.mock');
		return getSlaReportMock(query);
	}

	return apiClient<unknown>(withQuery(SLA_REPORT_PATH, query), {}, fetchImpl);
}

// O período não é enviado: a lista é do acúmulo, que não depende dele.
export async function getSlaReportRequests(query: SlaReportRequestsQuery): Promise<unknown> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.slaReport) {
		const { getSlaReportRequestsMock } = await import('$lib/mocks/sla-report.mock');
		return getSlaReportRequestsMock(query);
	}

	const { row, filters, page, pageSize } = query;
	const params = new URLSearchParams();

	if ('statusId' in row) {
		params.set('statusId', String(row.statusId));
	} else {
		params.set('stageId', String(row.stageId));
		if (row.nextStageId) params.set('nextStageId', String(row.nextStageId));
	}

	if (filters.categoryId) params.set('categoryId', filters.categoryId);
	if (filters.priorityId) params.set('priorityId', filters.priorityId);
	params.set('page', String(page));
	params.set('pageSize', String(pageSize));

	return apiClient<unknown>(`${SLA_REPORT_REQUESTS_PATH}?${params.toString()}`);
}

export async function getSlaReportFile(
	query: SlaReportQuery,
	format: SlaReportFileFormat
): Promise<FileDownload> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.slaReport) {
		const { getSlaReportFileMock } = await import('$lib/mocks/sla-report.mock');
		return getSlaReportFileMock(query, format);
	}

	const response = await apiFetch(withQuery(`${SLA_REPORT_PATH}.${format}`, query));

	return {
		blob: await response.blob(),
		filename: readDownloadFilename(response, `${FALLBACK_FILENAME}.${format}`)
	};
}
