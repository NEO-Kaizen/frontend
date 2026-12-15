// Arquivo baixado de um relatório (corpo + nome vindo do `Content-Disposition`).
export interface FileDownload {
	blob: Blob;
	filename: string;
}

export type QueueCsvDownload = FileDownload;
