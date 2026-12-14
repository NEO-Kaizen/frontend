import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import type { ConversationMessage } from '$lib/types/conversation';
import ConversationThread from './ConversationThread.svelte';

vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$env/dynamic/public', () => ({
	env: { PUBLIC_API_URL: 'http://localhost:3000' }
}));

function message(overrides: Partial<ConversationMessage> = {}): ConversationMessage {
	return {
		id: '2',
		content: 'Olá',
		author: { id: '7', name: 'Roberta Analista', avatarUrl: null, kind: 'responsible' },
		createdAt: '2026-12-06T12:00:00.000Z',
		editedAt: null,
		deletedAt: null,
		deletedBy: null,
		attachments: [],
		references: [],
		...overrides
	};
}

describe('ConversationThread', () => {
	it('mostra o skeleton no estado inicial', () => {
		render(ConversationThread, { props: { status: 'idle', error: null, messages: [] } });

		expect(screen.getByRole('status', { name: 'Carregando Conversa' })).toBeInTheDocument();
	});

	it('mostra o erro e permite tentar novamente', async () => {
		const onRetry = vi.fn();

		render(ConversationThread, {
			props: { status: 'error', error: 'Falha ao carregar.', messages: [], onRetry }
		});

		expect(screen.getByText('Falha ao carregar.')).toBeVisible();
		await fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
		expect(onRetry).toHaveBeenCalledTimes(1);
	});

	it('mostra o vazio quando não há Mensagens', () => {
		render(ConversationThread, { props: { status: 'ready', error: null, messages: [] } });

		expect(screen.getByText(/Nenhuma Mensagem ainda/)).toBeVisible();
	});

	it('mostra as Mensagens na ordem com autor, avatar e timestamp', () => {
		const { container } = render(ConversationThread, {
			props: {
				status: 'ready',
				error: null,
				messages: [message(), message({ id: '10', content: 'Depois' })]
			}
		});

		const ids = Array.from(container.querySelectorAll('[data-message-id]')).map((element) =>
			element.getAttribute('data-message-id')
		);

		expect(ids).toEqual(['2', '10']);
		expect(screen.getAllByText('Roberta Analista')).toHaveLength(2);
		expect(screen.getAllByText('RA')).toHaveLength(2);
		expect(container.querySelector('time')?.getAttribute('datetime')).toBe(
			'2026-12-06T12:00:00.000Z'
		);
	});

	it('mostra quem removeu a Mensagem no histórico do acompanhamento', () => {
		render(ConversationThread, {
			props: {
				status: 'ready',
				error: null,
				messages: [
					message({
						content: null,
						deletedAt: '2026-12-06T12:10:00.000Z',
						deletedBy: {
							id: '9',
							name: 'Moderador Interno',
							avatarUrl: null,
							kind: 'responsible'
						}
					})
				]
			}
		});

		expect(screen.getByText(/Mensagem removida/)).toBeVisible();
		expect(screen.getByText(/Moderador Interno/)).toBeVisible();
	});

	it('não duplica o rótulo Indisponível em Referência removida', () => {
		render(ConversationThread, {
			props: {
				status: 'ready',
				error: null,
				messages: [
					message({
						references: [
							{
								type: 'field',
								targetId: 'demand.title',
								name: 'Indisponível',
								value: null,
								available: false,
								downloadUrl: null
							}
						]
					})
				]
			}
		});

		expect(screen.getAllByText('Indisponível')).toHaveLength(1);
	});

	it('renderiza a Referência inline, no lugar do token do texto', async () => {
		const onReferenceClick = vi.fn();
		const { container } = render(ConversationThread, {
			props: {
				status: 'ready',
				error: null,
				onReferenceClick,
				messages: [
					message({
						content: 'Veja #Categoria agora',
						references: [
							{
								type: 'field',
								targetId: 'demand.category',
								name: 'Categoria',
								value: 'Automação',
								available: true,
								downloadUrl: null
							}
						]
					})
				]
			}
		});

		const content = container.querySelector('.message-content');

		expect(content?.textContent).toContain('Veja # Categoria Automação agora');
		expect(content?.querySelector('.reference-name')?.textContent).toBe('Categoria');
		expect(content?.querySelector('.reference-value')?.textContent).toBe('Automação');
		expect(container.querySelector('.reference-list')).not.toBeInTheDocument();

		await fireEvent.click(screen.getByRole('button', { name: /Categoria/ }));
		expect(onReferenceClick).toHaveBeenCalledWith(
			expect.objectContaining({ targetId: 'demand.category' })
		);
	});

	it('anexa inline ao fim as Referências legadas sem token no texto', () => {
		const { container } = render(ConversationThread, {
			props: {
				status: 'ready',
				error: null,
				messages: [
					message({
						content: 'Mensagem antiga',
						references: [
							{
								type: 'field',
								targetId: 'request.protocol',
								name: 'Protocolo',
								value: 'MAAT-8K3P-9X2M',
								available: true,
								downloadUrl: null
							}
						]
					})
				]
			}
		});

		const content = container.querySelector('.message-content');

		expect(content?.textContent).toContain('Mensagem antiga # Protocolo MAAT-8K3P-9X2M');
		expect(content?.querySelector('.reference-chip')).not.toBeNull();
	});

	it('preserva a posição de leitura ao carregar Mensagens antigas', async () => {
		let release!: () => void;
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		const onLoadOlder = vi.fn(() => gate);
		const { container } = render(ConversationThread, {
			props: {
				status: 'ready',
				error: null,
				messages: [message()],
				nextCursor: '2',
				onLoadOlder
			}
		});
		const thread = container.querySelector<HTMLElement>('.thread');

		if (!thread) throw new Error('Esperava a timeline renderizada.');

		Object.defineProperty(thread, 'scrollHeight', { value: 100, configurable: true });
		thread.scrollTop = 20;

		await fireEvent.click(screen.getByRole('button', { name: 'Carregar mensagens anteriores' }));
		Object.defineProperty(thread, 'scrollHeight', { value: 200, configurable: true });
		release();

		await vi.waitFor(() => expect(thread.scrollTop).toBe(120));
		expect(onLoadOlder).toHaveBeenCalledTimes(1);
	});

	it('não expõe download nem navegação de Referência em modo somente leitura', () => {
		render(ConversationThread, {
			props: {
				status: 'ready',
				error: null,
				readOnly: true,
				messages: [
					message({
						attachments: [
							{
								id: 'att-1',
								fileName: 'evidencia.pdf',
								mimeType: 'application/pdf',
								sizeBytes: 10,
								origin: 'conversation',
								canDownload: true,
								downloadUrl: '/requests/MAAT-8K3P-9X2M/conversation/attachments/att-1'
							}
						],
						references: [
							{
								type: 'field',
								targetId: 'request.protocol',
								name: 'Protocolo',
								value: 'MAAT-8K3P-9X2M',
								available: true,
								downloadUrl: null
							}
						]
					})
				]
			}
		});

		expect(screen.queryByRole('button', { name: /Baixar evidencia.pdf/ })).not.toBeInTheDocument();
		expect(screen.queryByRole('button', { name: /Protocolo/ })).not.toBeInTheDocument();
		expect(screen.getByText('evidencia.pdf')).toBeVisible();
		expect(screen.getByText('Protocolo')).toBeVisible();
	});
});
