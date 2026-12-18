import { MOCK_DOMAINS } from '$lib/mocks';
import { appendQueueFilterParams } from '$lib/utils/queue-filters';
import type { ExportDownload, QueueExportQuery } from '$lib/types/export';
import { fetchExportDownload } from './export-download';

const QUEUE_XLSX_PATH = '/reports/requests.xlsx';
const FALLBACK_XLSX_FILENAME = 'solicitacoes.xlsx';

export async function getQueueXlsx(query: QueueExportQuery): Promise<ExportDownload> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.reports) {
		const { exportQueueXlsxMock } = await import('$lib/mocks/reports.mock');
		return exportQueueXlsxMock(query);
	}

	const params = new URLSearchParams();
	appendQueueFilterParams(params, query);

	if (query.fields && query.fields.length > 0) {
		params.set('fields', query.fields.join(','));
	}

	if (query.presetId !== undefined) {
		params.set('presetId', String(query.presetId));
	}

	return fetchExportDownload(QUEUE_XLSX_PATH, params, FALLBACK_XLSX_FILENAME);
}
