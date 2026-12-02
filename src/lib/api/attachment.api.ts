import { apiFetch } from './client';
import { MOCK_DOMAINS } from '$lib/mocks';
import { resolveApiAssetUrl } from '$lib/utils/api-assets';
import { readDownloadFilename } from '$lib/utils/download';
import type { FileDownload } from '$lib/types/attachment';

// RF09 — visualizar e baixar Anexos. Contrato no backend:
// `GET /requests/{protocol}/attachments/{attachmentId}?disposition=inline|attachment`
// e `GET /requests/{protocol}/attachments/archive` (ZIP). Ambos exigem sessão.

const API_ATTACHMENT_PREFIX = '/requests/';

function archivePath(protocol: string): string {
	return `/requests/${encodeURIComponent(protocol)}/attachments/archive`;
}

function withDisposition(url: string, disposition: 'inline' | 'attachment'): string {
	const separator = url.includes('?') ? '&' : '?';
	return `${url}${separator}disposition=${disposition}`;
}

// Link para abrir o Anexo em nova aba. A navegação de topo leva o cookie de
// sessão (SameSite=Lax). URLs fora da API (mocks `/mocks/...`) ficam como estão.
export function buildAttachmentViewUrl(downloadUrl: string): string {
	if (!downloadUrl.startsWith(API_ATTACHMENT_PREFIX)) return downloadUrl;
	return withDisposition(resolveApiAssetUrl(downloadUrl) ?? downloadUrl, 'inline');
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
