import { apiClient, apiFetch } from './client';
import { MOCK_DOMAINS } from '$lib/mocks';
import type { FileDownload } from '$lib/types/attachment';
import { readDownloadFilename } from '$lib/utils/download';
import type { SlaReportQuery } from '$lib/types/sla-report';

// Contrato RF15 (#373): relatório e exportação CSV. Respostas cruas — a validação
// do payload fica no service. O XLSX é gerado no navegador a partir do CSV.

const SLA_REPORT_PATH = '/reports/sla';
const SLA_REPORT_CSV_PATH = '/reports/sla.csv';
const FALLBACK_FILENAME = 'relatorio-sla.csv';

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

export async function getSlaReportCsv(query: SlaReportQuery): Promise<FileDownload> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.slaReport) {
		const { getSlaReportCsvMock } = await import('$lib/mocks/sla-report.mock');
		return getSlaReportCsvMock(query);
	}

	const response = await apiFetch(withQuery(SLA_REPORT_CSV_PATH, query));

	return {
		blob: await response.blob(),
		filename: readDownloadFilename(response, FALLBACK_FILENAME)
	};
}
