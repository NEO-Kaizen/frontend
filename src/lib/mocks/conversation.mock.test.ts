import { beforeEach, describe, expect, it } from 'vitest';
import {
	__resetConversationMocks,
	createConversationMessageMock,
	deleteConversationMessageMock,
	getConversationMock,
	markConversationReadMock,
	updateConversationMessageMock
} from './conversation.mock';

const PROTOCOL = 'MAAT-8K3P-9X2M';
const AWAITING_PROTOCOL = 'MAAT-2R7Q-4M1C';

describe('conversation.mock', () => {
	beforeEach(() => {
		__resetConversationMocks();
	});

	it('devolve a página mais recente e pagina para trás pelo cursor', async () => {
		const latest = await getConversationMock(PROTOCOL, { limit: 1 });

		expect(latest.items.map((item) => item.id)).toEqual(['2']);
		expect(latest.nextCursor).toBe('2');

		const older = await getConversationMock(PROTOCOL, {
			cursor: latest.nextCursor,
			limit: 1
		});

		expect(older.items.map((item) => item.id)).toEqual(['1']);
		expect(older.nextCursor).toBeNull();
	});

	it('busca apenas as Mensagens posteriores ao cursor de polling', async () => {
		const page = await getConversationMock(PROTOCOL, { after: '1' });

		expect(page.items.map((item) => item.id)).toEqual(['2']);
	});

	it('marca a leitura e zera as não lidas', async () => {
		const before = await getConversationMock(PROTOCOL);

		expect(before.unread.hasUnread).toBe(true);

		const read = await markConversationReadMock(PROTOCOL, '2');
		const after = await getConversationMock(PROTOCOL);

		expect(read.unread.count).toBe(0);
		expect(after.unread.hasUnread).toBe(false);
	});

	it('cria, edita e remove uma Mensagem', async () => {
		const created = await createConversationMessageMock(PROTOCOL, { content: 'Nova' });
		const edited = await updateConversationMessageMock(PROTOCOL, created.id, {
			content: 'Editada'
		});

		expect(created.id).toBe('3');
		expect(edited.content).toBe('Editada');
		expect(edited.editedAt).not.toBeNull();

		const removed = await deleteConversationMessageMock(PROTOCOL, created.id);

		expect(removed.content).toBeNull();
		expect(removed.deletedAt).not.toBeNull();
	});

	it('mantém a Conversa vazia antes da designação do Responsável', async () => {
		const response = await getConversationMock(AWAITING_PROTOCOL);

		expect(response.state.awaitingResponsible).toBe(true);
		expect(response.items).toEqual([]);
		expect(response.unread).toEqual({ count: 0, hasUnread: false, lastUnreadAt: null });
	});

	it('resolve as Referências do catálogo e recusa alvo inexistente', async () => {
		const created = await createConversationMessageMock(PROTOCOL, {
			content: 'Referência',
			references: [{ type: 'field', targetId: 'request.protocol' }]
		});

		expect(created.references[0]?.name).toBe('Protocolo');
		await expect(
			createConversationMessageMock(PROTOCOL, {
				content: 'Referência inválida',
				references: [{ type: 'field', targetId: 'campo.inexistente' }]
			})
		).rejects.toThrow('inválida');
	});
});
