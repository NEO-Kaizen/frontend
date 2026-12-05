import { getAttachmentFile, getAttachmentsArchive } from '$lib/api/attachment.api';
import type { FileDownload } from '$lib/types/attachment';
import type { ApiError, Result } from '$lib/types/result';
import { toResult } from '$lib/utils/api-error';
import { startDownload } from '$lib/utils/download';
import { notifyError } from '$lib/utils/feedback';

// Códigos de negócio do backend (envelope de erro `code`) para o RF09.
const NO_ATTACHMENTS_CODE = 'request_has_no_attachments';
const FILE_UNAVAILABLE_CODE = 'attachment_file_unavailable';

const NETWORK_ERROR_MESSAGE = 'Não foi possível conectar ao servidor para baixar.';

function messageFor(error: ApiError, fallback: string): string {
	if (error.code === NO_ATTACHMENTS_CODE) return 'Esta solicitação não possui anexos.';
	if (error.code === FILE_UNAVAILABLE_CODE) {
		return 'Um ou mais arquivos não estão disponíveis para download. Contate o suporte.';
	}
	if (error.status === 401) return 'Entre com sua conta para baixar os anexos.';
	if (error.status === 403) {
		return 'Você não tem permissão para baixar os anexos desta solicitação.';
	}
	// O backend responde 404 uniforme para "não existe" e "fora do seu alcance"
	// (não revela a existência do protocolo — docs/rules/attachments.md no
	// backend), então a mensagem cobre os dois casos.
	if (error.status === 404) {
		return 'Você não tem acesso aos anexos desta solicitação ou ela não foi encontrada.';
	}
	return fallback;
}

// Todos os Anexos da solicitação em um ZIP (`anexos-{protocolo}.zip`).
export function downloadAttachmentsArchive(protocol: string): Promise<Result<FileDownload>> {
	return toResult(
		getAttachmentsArchive(protocol),
		(error) => messageFor(error, 'Não foi possível baixar os anexos.'),
		NETWORK_ERROR_MESSAGE
	);
}

// Um Anexo pelo `downloadUrl` devolvido no detalhe.
export function downloadAttachment(
	downloadUrl: string,
	fileName: string
): Promise<Result<FileDownload>> {
	return toResult(
		getAttachmentFile(downloadUrl, fileName),
		(error) => messageFor(error, 'Não foi possível baixar o anexo.'),
		NETWORK_ERROR_MESSAGE
	);
}

// Fluxo completo usado pelos componentes: baixa, entrega o arquivo ao navegador
// ou mostra o erro no Toast global. Retorna se o download foi iniciado.
//
// Os efeitos de UI (Toast + download) ficam no service por decisão do time
// (revisão do PR #339): AttachmentList e RequestRowActions compartilham o
// mesmo fluxo, sem duplicar o tratamento de erro em cada chamador.
async function saveDownload(result: Promise<Result<FileDownload>>): Promise<boolean> {
	const outcome = await result;
	if (!outcome.ok) {
		notifyError(outcome.error.message);
		return false;
	}
	startDownload(outcome.data.blob, outcome.data.filename);
	return true;
}

export function saveAttachmentsArchive(protocol: string): Promise<boolean> {
	return saveDownload(downloadAttachmentsArchive(protocol));
}

export function saveAttachment(downloadUrl: string, fileName: string): Promise<boolean> {
	return saveDownload(downloadAttachment(downloadUrl, fileName));
}
