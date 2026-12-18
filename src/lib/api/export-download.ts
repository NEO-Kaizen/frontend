import { apiFetch } from './client';
import { readDownloadFilename } from '$lib/utils/download';
import type { ExportDownload } from '$lib/types/export';

/** Transporte comum dos downloads XLSX (query string + blob + filename). */
export async function fetchExportDownload(
	path: string,
	params: URLSearchParams,
	fallbackFilename: string
): Promise<ExportDownload> {
	const queryString = params.toString();
	const response = await apiFetch(queryString ? `${path}?${queryString}` : path);

	return {
		blob: await response.blob(),
		filename: readDownloadFilename(response, fallbackFilename)
	};
}
