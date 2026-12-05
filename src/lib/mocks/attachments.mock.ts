import { ApiError } from '$lib/types/result';
import type { FileDownload } from '$lib/types/attachment';

// Mocks de download (RF09): conteúdo fictício só para exercitar o fluxo de UI.
// Cenários por sentinela (mesmo padrão de `status-time.mock.ts`):
// - ZIP do protocolo MAAT-0000-0000: 404 `request_has_no_attachments` (vazio);
// - download do arquivo `arquivo-indisponivel.txt`: 409
//   `attachment_file_unavailable`;
// - demais chamadas: sucesso com conteúdo fictício.

const EMPTY_ARCHIVE_PROTOCOLS = new Set(['MAAT-0000-0000']);
const UNAVAILABLE_FILES = new Set(['arquivo-indisponivel.txt']);

export function getAttachmentFileMock(filename: string): Promise<FileDownload> {
	if (UNAVAILABLE_FILES.has(filename)) {
		return Promise.reject(new ApiError(409, 'Anexo indisponível.', 'attachment_file_unavailable'));
	}

	return Promise.resolve({
		blob: new Blob([`Arquivo de demonstração: ${filename}`], { type: 'text/plain' }),
		filename
	});
}

export function getAttachmentsArchiveMock(protocol: string): Promise<FileDownload> {
	if (EMPTY_ARCHIVE_PROTOCOLS.has(protocol)) {
		return Promise.reject(
			new ApiError(404, 'Solicitação não encontrada', 'request_has_no_attachments')
		);
	}

	return Promise.resolve({
		blob: new Blob([`Pacote de demonstração dos anexos de ${protocol}`], {
			type: 'application/zip'
		}),
		filename: `anexos-${protocol}.zip`
	});
}
