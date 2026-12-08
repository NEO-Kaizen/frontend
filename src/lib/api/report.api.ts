import { apiFetch } from './client';
import { MOCK_DOMAINS } from '$lib/mocks';
import { appendQueueFilterParams } from '$lib/utils/queue-filters';
import type { ExportDownload, QueueExportQuery } from '$lib/types/export';
import type { QueueFilterQuery } from '$lib/types/queue';
import type { QueueCsvDownload } from '$lib/types/report';

const QUEUE_CSV_PATH = '/reports/requests.csv';
const QUEUE_XLSX_PATH = '/reports/requests.xlsx';
const FALLBACK_CSV_FILENAME = 'solicitacoes.csv';
const FALLBACK_XLSX_FILENAME = 'solicitacoes.xlsx';

function withQuery(path: string, params: URLSearchParams): string {
	const query = params.toString();
	return query ? `${path}?${query}` : path;
}

function readFilename(response: Response, fallback: string): string {
	const disposition = response.headers.get('content-disposition');
	const match = disposition?.match(/filename="([^"]+)"/i);
	return match?.[1] ?? fallback;
}

export async function getQueueCsv(filters: QueueFilterQuery): Promise<QueueCsvDownload> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.reports) {
		const { exportQueueCsvMock } = await import('$lib/mocks/reports.mock');
		return exportQueueCsvMock(filters);
	}

	const params = new URLSearchParams();
	appendQueueFilterParams(params, filters);
	const response = await apiFetch(withQuery(QUEUE_CSV_PATH, params));

	return {
		blob: await response.blob(),
		filename: readFilename(response, FALLBACK_CSV_FILENAME)
	};
}

export async function getQueueXlsx(query: QueueExportQuery): Promise<ExportDownload> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.reports) {
		const { exportQueueXlsxMock } = await import('$lib/mocks/reports.mock');
		return exportQueueXlsxMock(query);
	}

	const params = new URLSearchParams();

	if (query.search) params.set('search', query.search);
	if (query.status) params.set('status', query.status);
	if (query.priority) params.set('priority', query.priority);
	if (query.assigneeId) params.set('assigneeId', query.assigneeId);

	if (query.fields && query.fields.length > 0) {
		params.set('fields', query.fields.join(','));
	}

	if (query.presetId !== undefined) {
		params.set('presetId', String(query.presetId));
	}

	const response = await apiFetch(withQuery(QUEUE_XLSX_PATH, params));

	return {
		blob: await response.blob(),
		filename: readFilename(response, FALLBACK_XLSX_FILENAME)
	};
}
