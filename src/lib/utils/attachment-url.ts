import { resolveApiAssetUrl } from './api-assets';

// RF09 — URLs dos Anexos. Contrato no backend:
// `GET /requests/{protocol}/attachments/{attachmentId}?disposition=inline|attachment`.
const API_ATTACHMENT_PREFIX = '/requests/';

export function withDisposition(url: string, disposition: 'inline' | 'attachment'): string {
	const separator = url.includes('?') ? '&' : '?';
	return `${url}${separator}disposition=${disposition}`;
}

// Link para abrir o Anexo em nova aba. A navegação de topo leva o cookie de
// sessão (SameSite=Lax). URLs fora da API (mocks `/mocks/...`) ficam como estão.
export function buildAttachmentViewUrl(downloadUrl: string): string {
	if (!downloadUrl.startsWith(API_ATTACHMENT_PREFIX)) return downloadUrl;
	return withDisposition(resolveApiAssetUrl(downloadUrl) ?? downloadUrl, 'inline');
}
