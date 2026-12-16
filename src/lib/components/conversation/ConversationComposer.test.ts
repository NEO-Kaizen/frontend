import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import ConversationComposer from './ConversationComposer.svelte';
import type { ConversationMessage } from '$lib/types/conversation';

const sentMessage: ConversationMessage = {
	id: '1',
	content: 'Veja #Categoria',
	author: { id: '7', name: 'Roberta Analista', avatarUrl: null, kind: 'responsible' },
	createdAt: '2026-12-06T12:00:00.000Z',
	editedAt: null,
	deletedAt: null,
	deletedBy: null,
	attachments: [],
	references: []
};

vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$env/dynamic/public', () => ({
	env: { PUBLIC_API_URL: 'http://localhost:3000' }
}));

describe('ConversationComposer — acessibilidade', () => {
	it('expõe o textarea como combobox e liga o listbox de Referências', async () => {
		render(ConversationComposer, {
			props: {
				catalog: [
					{
						type: 'field',
						targetId: 'demand.category',
						name: 'Categoria',
						value: 'Automação',
						available: true,
						downloadUrl: null
					}
				]
			}
		});

		const textarea = screen.getByRole('combobox', { name: 'Mensagem da Conversa' });

		expect(textarea).toHaveAttribute('aria-expanded', 'false');

		await fireEvent.input(textarea, { target: { value: 'Veja #' } });

		expect(textarea).toHaveAttribute('aria-expanded', 'true');
		expect(textarea).toHaveAttribute('aria-controls', 'conversation-reference-list');
	});

	it('insere o token #Nome no texto ao selecionar a Referência', async () => {
		const onSend = vi.fn(async () => ({ ok: true as const, data: sentMessage }));
		render(ConversationComposer, {
			props: {
				catalog: [
					{
						type: 'field',
						targetId: 'demand.category',
						name: 'Categoria',
						value: 'Automação',
						available: true,
						downloadUrl: null
					}
				],
				onSend
			}
		});

		const textarea = screen.getByRole('combobox', { name: 'Mensagem da Conversa' });

		await fireEvent.input(textarea, { target: { value: 'Veja #Cat' } });
		await fireEvent.mouseDown(screen.getByRole('option', { name: /Categoria/ }));

		expect(textarea).toHaveValue('Veja #Categoria');
		expect(screen.queryByLabelText('Referências selecionadas')).not.toBeInTheDocument();

		await fireEvent.keyDown(textarea, { key: 'Enter', ctrlKey: true });

		expect(onSend).toHaveBeenCalledWith({
			content: 'Veja #Categoria',
			references: [{ type: 'field', targetId: 'demand.category' }],
			attachments: []
		});
	});

	it('remove a Referência do envio quando o token é apagado do texto', async () => {
		const onSend = vi.fn(async () => ({ ok: true as const, data: sentMessage }));
		render(ConversationComposer, {
			props: {
				catalog: [
					{
						type: 'field',
						targetId: 'demand.category',
						name: 'Categoria',
						value: 'Automação',
						available: true,
						downloadUrl: null
					}
				],
				onSend
			}
		});

		const textarea = screen.getByRole('combobox', { name: 'Mensagem da Conversa' });

		await fireEvent.input(textarea, { target: { value: 'Veja #Cat' } });
		await fireEvent.mouseDown(screen.getByRole('option', { name: /Categoria/ }));
		await fireEvent.input(textarea, { target: { value: 'Veja ' } });
		await fireEvent.keyDown(textarea, { key: 'Enter', ctrlKey: true });

		expect(onSend).toHaveBeenCalledWith({
			content: 'Veja ',
			references: [],
			attachments: []
		});
	});
});
