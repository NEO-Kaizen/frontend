// Arquivo baixado de um relatório (corpo + nome vindo do `Content-Disposition`).
export interface CsvDownload {
	blob: Blob;
	filename: string;
}

export type QueueCsvDownload = CsvDownload;
