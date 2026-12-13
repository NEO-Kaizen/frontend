// Arquivo binário recebido da API, pronto para virar download no navegador.
export interface FileDownload {
	blob: Blob;
	filename: string;
}

// Anexo como a UI o exibe — denominador comum entre o detalhe interno
// (`InternalAttachment`) e o acompanhamento do solicitante
// (`RequesterAttachment`). `downloadUrl` é o caminho relativo à API devolvido
// pelo backend (RF09); `null`/vazio quando o download não é oferecido.
export interface AttachmentListItem {
	key: string;
	fileName: string;
	mimeType: string;
	sizeBytes: number;
	downloadUrl: string | null;
	canDownload: boolean;
}
