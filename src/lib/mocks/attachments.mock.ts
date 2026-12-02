import type { FileDownload } from '$lib/types/attachment';

// Mocks de download (RF09): conteúdo fictício só para exercitar o fluxo de UI.
export function getAttachmentFileMock(filename: string): Promise<FileDownload> {
	return Promise.resolve({
		blob: new Blob([`Arquivo de demonstração: ${filename}`], { type: 'text/plain' }),
		filename
	});
}

export function getAttachmentsArchiveMock(protocol: string): Promise<FileDownload> {
	return Promise.resolve({
		blob: new Blob([`Pacote de demonstração dos anexos de ${protocol}`], {
			type: 'application/zip'
		}),
		filename: `anexos-${protocol}.zip`
	});
}
