import { apiFetch } from './client';
import { MOCK_DOMAINS } from '$lib/mocks';
import type { ExportDownload, QueueExportQuery } from '$lib/types/export';
import type { QueueFilterQuery } from '$lib/types/queue';
import type { QueueCsvDownload } from '$lib/types/report';

const QUEUE_CSV_PATH = '/reports/requests.csv';
const QUEUE_XLSX_PATH = '/reports/requests.xlsx';
const FALLBACK_CSV_FILENAME = 'solicitacoes.csv';
const FALLBACK_XLSX_FILENAME = 'solicitacoes.xlsx';

interface QueueFilterParams {
	search?: string;
	status?: string;
	priority?: string;
	assigneeId?: string;
}

function buildQueueQuery(filters: QueueFilterParams): URLSearchParams {
	const params = new URLSearchParams();

	if (filters.search) params.set('search', filters.search);
	if (filters.status) params.set('status', filters.status);
	if (filters.priority) params.set('priority', filters.priority);
	if (filters.assigneeId) params.set('assigneeId', filters.assigneeId);

	return params;
}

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

	const response = await apiFetch(withQuery(QUEUE_CSV_PATH, buildQueueQuery(filters)));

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

	const params = buildQueueQuery(query);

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
