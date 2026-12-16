import { apiFetch } from './client';
import { MOCK_DOMAINS } from '$lib/mocks';
import { appendQueueFilterParams } from '$lib/utils/queue-filters';
import type { QueueFilterQuery } from '$lib/types/queue';
import type { QueueCsvDownload } from '$lib/types/report';
import { readDownloadFilename } from '$lib/utils/download';

const QUEUE_EXPORT_PATH = '/reports/requests.csv';
const FALLBACK_FILENAME = 'solicitacoes.csv';

function buildQuery(filters: QueueFilterQuery): string {
	const params = new URLSearchParams();

	appendQueueFilterParams(params, filters);

	const query = params.toString();
	return query ? `${QUEUE_EXPORT_PATH}?${query}` : QUEUE_EXPORT_PATH;
}

export async function getQueueCsv(filters: QueueFilterQuery): Promise<QueueCsvDownload> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.reports) {
		const { exportQueueCsvMock } = await import('$lib/mocks/reports.mock');
		return exportQueueCsvMock(filters);
	}

	const response = await apiFetch(buildQuery(filters));

	return {
		blob: await response.blob(),
		filename: readDownloadFilename(response, FALLBACK_FILENAME)
	};
}
