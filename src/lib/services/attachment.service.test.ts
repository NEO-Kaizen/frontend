import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '$lib/types/result';
import type { FileDownload } from '$lib/types/attachment';

const { getAttachmentFile, getAttachmentsArchive, startDownload, notifyError } = vi.hoisted(() => ({
	getAttachmentFile: vi.fn(),
	getAttachmentsArchive: vi.fn(),
	startDownload: vi.fn(),
	notifyError: vi.fn()
}));

vi.mock('$lib/api/attachment.api', () => ({ getAttachmentFile, getAttachmentsArchive }));
vi.mock('$lib/utils/download', () => ({ startDownload }));
vi.mock('$lib/utils/feedback', () => ({ notifyError }));

const { downloadAttachment, downloadAttachmentsArchive, saveAttachment, saveAttachmentsArchive } =
	await import('./attachment.service');

const PROTOCOL = 'MAAT-8K3P-9X2M';
const archive: FileDownload = { blob: new Blob(['zip']), filename: `anexos-${PROTOCOL}.zip` };

beforeEach(() => {
	vi.clearAllMocks();
});

describe('attachment.service — mensagens de erro (RF09)', () => {
	it.each([
		[new ApiError(404, 'x', 'request_has_no_attachments'), 'Esta solicitação não possui anexos.'],
		[
			new ApiError(409, 'x', 'attachment_file_unavailable'),
			'Um ou mais arquivos não estão disponíveis para download. Contate o suporte.'
		],
		[new ApiError(401, 'x'), 'Entre com sua conta para baixar os anexos.'],
		[new ApiError(403, 'x'), 'Você não tem permissão para baixar os anexos desta solicitação.'],
		[
			new ApiError(404, 'x'),
			'Você não tem acesso aos anexos desta solicitação ou ela não foi encontrada.'
		],
		[new ApiError(500, 'x'), 'Não foi possível baixar os anexos.']
	])('ZIP: %o → mensagem amigável', async (error, message) => {
		getAttachmentsArchive.mockRejectedValueOnce(error);

		const result = await downloadAttachmentsArchive(PROTOCOL);

		expect(result).toEqual({ ok: false, error: { status: error.status, message } });
	});

	it('falha de rede vira mensagem de conexão, sem status', async () => {
		getAttachmentFile.mockRejectedValueOnce(new TypeError('Failed to fetch'));

		const result = await downloadAttachment('/requests/x/attachments/1', 'a.pdf');

		expect(result).toEqual({
			ok: false,
			error: { message: 'Não foi possível conectar ao servidor para baixar.' }
		});
	});

	it('anexo individual usa o fallback próprio em erro desconhecido', async () => {
		getAttachmentFile.mockRejectedValueOnce(new ApiError(500, 'x'));

		const result = await downloadAttachment('/requests/x/attachments/1', 'a.pdf');

		expect(result.ok === false && result.error.message).toBe('Não foi possível baixar o anexo.');
	});
});

describe('attachment.service — fluxo de salvar', () => {
	it('ZIP com sucesso: entrega o arquivo ao navegador e não mostra Toast', async () => {
		getAttachmentsArchive.mockResolvedValueOnce(archive);

		await expect(saveAttachmentsArchive(PROTOCOL)).resolves.toBe(true);

		expect(getAttachmentsArchive).toHaveBeenCalledWith(PROTOCOL);
		expect(startDownload).toHaveBeenCalledWith(archive.blob, archive.filename);
		expect(notifyError).not.toHaveBeenCalled();
	});

	it('ZIP com erro: mostra o Toast e não inicia download', async () => {
		getAttachmentsArchive.mockRejectedValueOnce(
			new ApiError(404, 'x', 'request_has_no_attachments')
		);

		await expect(saveAttachmentsArchive(PROTOCOL)).resolves.toBe(false);

		expect(notifyError).toHaveBeenCalledWith('Esta solicitação não possui anexos.');
		expect(startDownload).not.toHaveBeenCalled();
	});

	it('anexo individual com sucesso usa o nome devolvido pela API', async () => {
		const file: FileDownload = { blob: new Blob(['pdf']), filename: 'relatório.pdf' };
		getAttachmentFile.mockResolvedValueOnce(file);

		await expect(saveAttachment('/requests/x/attachments/1', 'fallback.pdf')).resolves.toBe(true);

		expect(getAttachmentFile).toHaveBeenCalledWith('/requests/x/attachments/1', 'fallback.pdf');
		expect(startDownload).toHaveBeenCalledWith(file.blob, 'relatório.pdf');
	});
});
