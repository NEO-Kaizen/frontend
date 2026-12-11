import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
	ConversationMessage,
	ConversationReference,
	ConversationResponse
} from '$lib/types/conversation';
import ConversationPanel from './ConversationPanel.svelte';

vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$env/dynamic/public', () => ({
	env: { PUBLIC_API_URL: 'http://localhost:3000' }
}));

const mocks = vi.hoisted(() => ({
	loadConversation: vi.fn(),
	editConversationMessage: vi.fn()
}));

vi.mock('$lib/services/conversation.service', async (importOriginal) => {
	const actual = await importOriginal<typeof import('$lib/services/conversation.service')>();
	return {
		...actual,
		loadConversation: mocks.loadConversation,
		editConversationMessage: mocks.editConversationMessage,
		sendConversationMessage: vi.fn(async () => ({ ok: false, error: { message: 'não usado' } })),
		markConversationRead: vi.fn(async () => ({
			ok: true,
			data: { count: 0, hasUnread: false, lastUnreadAt: null }
		}))
	};
});

function reference(overrides: Partial<ConversationReference>): ConversationReference {
	return {
		type: 'field',
		targetId: 'demand.category',
		name: 'Categoria',
		value: 'Automação',
		available: true,
		downloadUrl: null,
		...overrides
	};
}

function message(overrides: Partial<ConversationMessage>): ConversationMessage {
	return {
		id: '10',
		content: 'Mensagem',
		author: { id: '1', name: 'Ana Souza', avatarUrl: null, kind: 'responsible' },
		createdAt: new Date().toISOString(),
		editedAt: null,
		deletedAt: null,
		deletedBy: null,
		attachments: [],
		references: [],
		...overrides
	};
}

function responseFor(item: ConversationMessage): ConversationResponse {
	return {
		protocol: 'MAAT-3V8K-6JPN',
		state: { responseLocked: false, awaitingResponsible: false, isTerminal: false },
		items: [item],
		referenceCatalog: item.references,
		unread: { count: 0, hasUnread: false, lastUnreadAt: null },
		receipts: [],
		nextCursor: null,
		pollCursor: null
	};
}

async function renderPanelWith(item: ConversationMessage) {
	mocks.loadConversation.mockResolvedValue({ ok: true, data: responseFor(item) });
	mocks.editConversationMessage.mockImplementation(async (_protocol, _id, draft) => ({
		ok: true,
		data: { ...item, content: draft.content }
	}));

	const utils = render(ConversationPanel, {
		props: {
			protocol: 'MAAT-3V8K-6JPN',
			mode: 'internal',
			viewerId: '1',
			canWrite: true,
			canMarkRead: false
		}
	});

	await screen.findByRole('button', { name: 'Editar Mensagem de Ana Souza' });
	return utils;
}

async function startEditAndSave(newContent: string): Promise<void> {
	await fireEvent.click(screen.getByRole('button', { name: 'Editar Mensagem de Ana Souza' }));
	const textarea = await screen.findByLabelText('Editar Mensagem');

	if (newContent !== '') await fireEvent.input(textarea, { target: { value: newContent } });
	await fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
	await waitFor(() => expect(mocks.editConversationMessage).toHaveBeenCalled());
}

beforeEach(() => {
	vi.clearAllMocks();
});

describe('ConversationPanel — edição de Referências', () => {
	it('materializa tokens de mensagem legada ao editar e preserva a Referência ao salvar', async () => {
		await renderPanelWith(
			message({
				content: 'Mensagem antiga',
				references: [
					reference({ targetId: 'request.protocol', name: 'Protocolo', value: 'MAAT-3V8K-6JPN' })
				]
			})
		);

		await fireEvent.click(screen.getByRole('button', { name: 'Editar Mensagem de Ana Souza' }));
		const textarea = await screen.findByLabelText('Editar Mensagem');
		expect(textarea).toHaveValue('Mensagem antiga #Protocolo');

		await fireEvent.input(textarea, { target: { value: 'Mensagem antiga #Protocolo editada' } });
		await fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
		await waitFor(() => expect(mocks.editConversationMessage).toHaveBeenCalled());

		expect(mocks.editConversationMessage.mock.calls[0][2]).toMatchObject({
			content: 'Mensagem antiga #Protocolo editada',
			references: [{ type: 'field', targetId: 'request.protocol' }]
		});
	});

	it('remove do envio a Referência cujo token foi apagado na edição', async () => {
		await renderPanelWith(message({ content: 'Veja #Categoria', references: [reference({})] }));

		await startEditAndSave('Veja');

		expect(mocks.editConversationMessage.mock.calls[0][2]).toMatchObject({
			content: 'Veja',
			references: []
		});
	});

	it('não mutila token disponível mais longo ao salvar com homônimo indisponível curto', async () => {
		const disponivel = reference({
			type: 'attachment',
			targetId: 'att-2',
			name: 'fluxo.pdf.revisado',
			value: null
		});
		const indisponivel = reference({
			type: 'attachment',
			targetId: 'att-1',
			name: 'fluxo.pdf',
			value: null,
			available: false
		});

		await renderPanelWith(
			message({
				content: 'Veja #fluxo.pdf.revisado e #fluxo.pdf fim',
				references: [disponivel, indisponivel]
			})
		);

		await startEditAndSave('');

		expect(mocks.editConversationMessage.mock.calls[0][2]).toMatchObject({
			content: 'Veja #fluxo.pdf.revisado e  fim',
			references: [{ type: 'attachment', targetId: 'att-2' }]
		});
	});
});
