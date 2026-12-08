import { apiFetch } from './client';
import { MOCK_DOMAINS } from '$lib/mocks';
import { withDisposition } from '$lib/utils/attachment-url';
import { readDownloadFilename } from '$lib/utils/download';
import type { FileDownload } from '$lib/types/attachment';

// RF09 — visualizar e baixar Anexos. Contrato no backend:
// `GET /requests/{protocol}/attachments/{attachmentId}?disposition=inline|attachment`
// e `GET /requests/{protocol}/attachments/archive` (ZIP). Ambos exigem sessão.

function archivePath(protocol: string): string {
	return `/requests/${encodeURIComponent(protocol)}/attachments/archive`;
}

export async function getAttachmentFile(
	downloadUrl: string,
	fallbackFilename: string
): Promise<FileDownload> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.request) {
		const { getAttachmentFileMock } = await import('$lib/mocks/attachments.mock');
		return getAttachmentFileMock(fallbackFilename);
	}

	const response = await apiFetch(withDisposition(downloadUrl, 'attachment'));

	return {
		blob: await response.blob(),
		filename: readDownloadFilename(response, fallbackFilename)
	};
}

export async function getAttachmentsArchive(protocol: string): Promise<FileDownload> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.request) {
		const { getAttachmentsArchiveMock } = await import('$lib/mocks/attachments.mock');
		return getAttachmentsArchiveMock(protocol);
	}

	const response = await apiFetch(archivePath(protocol));

	return {
		blob: await response.blob(),
		filename: readDownloadFilename(response, `anexos-${protocol}.zip`)
	};
}
