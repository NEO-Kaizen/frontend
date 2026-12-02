import { getAttachmentFile, getAttachmentsArchive } from '$lib/api/attachment.api';
import type { FileDownload } from '$lib/types/attachment';
import { ApiError, type Result } from '$lib/types/result';

// Códigos de negócio do backend (envelope de erro `code`) para o RF09.
const NO_ATTACHMENTS_CODE = 'request_has_no_attachments';
const FILE_UNAVAILABLE_CODE = 'attachment_file_unavailable';

function messageFor(error: ApiError, fallback: string): string {
	if (error.code === NO_ATTACHMENTS_CODE) return 'Esta solicitação não possui anexos.';
	if (error.code === FILE_UNAVAILABLE_CODE) {
		return 'Um ou mais arquivos não estão disponíveis para download. Contate o suporte.';
	}
	if (error.status === 401) return 'Entre com sua conta para baixar os anexos.';
	if (error.status === 403)
		return 'Você não tem permissão para baixar os anexos desta solicitação.';
	if (error.status === 404) return 'Solicitação ou anexo não encontrado.';
	return fallback;
}

async function toResult(
	promise: Promise<FileDownload>,
	fallback: string
): Promise<Result<FileDownload>> {
	try {
		return { ok: true, data: await promise };
	} catch (error) {
		if (error instanceof ApiError) {
			return { ok: false, error: { status: error.status, message: messageFor(error, fallback) } };
		}
		return { ok: false, error: { message: 'Não foi possível conectar ao servidor para baixar.' } };
	}
}

// Todos os Anexos da solicitação em um ZIP (`anexos-{protocolo}.zip`).
export function downloadAttachmentsArchive(protocol: string): Promise<Result<FileDownload>> {
	return toResult(getAttachmentsArchive(protocol), 'Não foi possível baixar os anexos.');
}

// Um Anexo pelo `downloadUrl` devolvido no detalhe.
export function downloadAttachment(
	downloadUrl: string,
	fileName: string
): Promise<Result<FileDownload>> {
	return toResult(getAttachmentFile(downloadUrl, fileName), 'Não foi possível baixar o anexo.');
}
