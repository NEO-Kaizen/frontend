import { describe, expect, it } from 'vitest';
import { getAttachmentFileMock, getAttachmentsArchiveMock } from './attachments.mock';

const PROTOCOL = 'MAAT-8K3P-9X2M';

describe('attachments.mock (RF09)', () => {
	it('arquivo fictício em cenário de sucesso', async () => {
		const file = await getAttachmentFileMock('relatorio.txt');

		expect(file.filename).toBe('relatorio.txt');
		expect(file.blob).toBeInstanceOf(Blob);
		expect(file.blob.type).toBe('text/plain');
	});

	it('ZIP fictício usa o nome anexos-{protocolo}.zip', async () => {
		const archive = await getAttachmentsArchiveMock(PROTOCOL);

		expect(archive.filename).toBe(`anexos-${PROTOCOL}.zip`);
		expect(archive.blob.type).toBe('application/zip');
	});

	it('solicitação vazia (sentinela) rejeita com 404 e código do backend', async () => {
		await expect(getAttachmentsArchiveMock('MAAT-0000-0000')).rejects.toMatchObject({
			status: 404,
			code: 'request_has_no_attachments'
		});
	});

	it('arquivo indisponível (sentinela) rejeita com 409 e código do backend', async () => {
		await expect(getAttachmentFileMock('arquivo-indisponivel.txt')).rejects.toMatchObject({
			status: 409,
			code: 'attachment_file_unavailable'
		});
	});
});
