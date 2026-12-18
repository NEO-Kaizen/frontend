import type { ExportDownload, QueueExportQuery } from '$lib/types/export';

export function exportQueueXlsxMock(query: QueueExportQuery): Promise<ExportDownload> {
	void query;

	return Promise.resolve({
		blob: new Blob(['Arquivo XLSX demonstrativo'], {
			type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
		}),
		filename: 'solicitacoes-demo.xlsx'
	});
}
