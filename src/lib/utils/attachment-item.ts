import type { AttachmentListItem } from '$lib/types/attachment';

// Campos de Anexo comuns ao detalhe interno (`InternalAttachment`) e ao
// acompanhamento do solicitante (`RequesterAttachment`) — o denominador
// da lista de Anexos do RF09.
interface ApiAttachment {
	fileName: string;
	mimeType: string;
	sizeBytes: number;
	downloadUrl: string | null;
	canDownload: boolean;
}

// Mapeia um Anexo da API para o item exibido pela AttachmentList. A chave fica
// por conta do chamador: `id` no acompanhamento, `downloadUrl`/índice no
// detalhe interno (que não traz `id` por Anexo).
export function toAttachmentListItem(attachment: ApiAttachment, key: string): AttachmentListItem {
	return {
		key,
		fileName: attachment.fileName,
		mimeType: attachment.mimeType,
		sizeBytes: attachment.sizeBytes,
		downloadUrl: attachment.downloadUrl ? attachment.downloadUrl : null,
		canDownload: attachment.canDownload
	};
}
