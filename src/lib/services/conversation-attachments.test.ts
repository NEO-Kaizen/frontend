import { describe, expect, it } from 'vitest';
import { resolveConversationFileMime } from '$lib/utils/conversation-files';
import {
	validateConversationAttachmentFile,
	validateConversationAttachmentSelection
} from './conversation-attachments';

function file(name: string, size: number, type = ''): File {
	return { name, size, type } as File;
}

describe('conversation-attachments', () => {
	it('resolve o MIME pela extensão quando o navegador não informa', () => {
		expect(resolveConversationFileMime(file('evidencia.PDF', 10))).toBe('application/pdf');
		expect(resolveConversationFileMime(file('foto.jpg', 10))).toBe('image/jpeg');
	});

	it('aceita a allowlist e rejeita extensão fora dela', () => {
		expect(validateConversationAttachmentFile(file('evidencia.pdf', 10))).toBeNull();
		expect(validateConversationAttachmentFile(file('script.exe', 10))).toContain(
			'Formato não permitido'
		);
	});

	it('rejeita arquivo vazio e MIME incompatível com a extensão', () => {
		expect(validateConversationAttachmentFile(file('vazio.pdf', 0, 'application/pdf'))).toContain(
			'vazio'
		);
		expect(validateConversationAttachmentFile(file('falso.pdf', 10, 'image/png'))).toContain(
			'Formato não permitido'
		);
	});

	it('aplica o limite de 10 MB para documento e 30 MB para imagem', () => {
		expect(
			validateConversationAttachmentFile(file('grande.pdf', 11 * 1024 * 1024, 'application/pdf'))
		).toContain('10 MB');
		expect(
			validateConversationAttachmentFile(file('foto.png', 31 * 1024 * 1024, 'image/png'))
		).toContain('30 MB');
		expect(
			validateConversationAttachmentFile(file('foto.png', 30 * 1024 * 1024, 'image/png'))
		).toBeNull();
	});

	it('limita a seleção a 5 arquivos', () => {
		const first = file('a.pdf', 10, 'application/pdf');
		const result = validateConversationAttachmentSelection([
			first,
			file('a.pdf', 10, 'application/pdf'),
			file('b.pdf', 10, 'application/pdf'),
			file('c.pdf', 10, 'application/pdf'),
			file('d.pdf', 10, 'application/pdf'),
			file('e.pdf', 10, 'application/pdf'),
			file('f.pdf', 10, 'application/pdf')
		]);

		expect(result.valid).toHaveLength(5);
		expect(result.rejected).toHaveLength(2);
	});

	it('rejeita a seleção que passa de 50 MB somados', () => {
		const result = validateConversationAttachmentSelection([
			file('a.png', 30 * 1024 * 1024, 'image/png'),
			file('b.png', 30 * 1024 * 1024, 'image/png')
		]);

		expect(result.valid).toHaveLength(1);
		expect(result.rejected[0]?.message).toContain('50 MB');
	});
});
