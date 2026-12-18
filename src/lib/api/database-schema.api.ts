import { apiFetch } from './client';
import { readDownloadFilename } from '$lib/utils/download';
import type { SchemaSqlDownload } from '$lib/types/database-schema';

const SCHEMA_EXPORT_PATH = '/portal-config/export.sql';
const SCHEMA_FALLBACK_FILENAME = 'schema.sql';

export async function getDatabaseSchemaSql(): Promise<SchemaSqlDownload> {
	const response = await apiFetch(SCHEMA_EXPORT_PATH);
	const receivedFilename = readDownloadFilename(response, SCHEMA_FALLBACK_FILENAME);
	const filename = /^[a-zA-Z0-9._-]+\.sql$/i.test(receivedFilename)
		? receivedFilename
		: SCHEMA_FALLBACK_FILENAME;

	return { blob: await response.blob(), filename };
}
