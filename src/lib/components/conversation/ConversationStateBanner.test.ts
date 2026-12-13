import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import ConversationStateBanner from './ConversationStateBanner.svelte';

const LOCKED = { responseLocked: true, awaitingResponsible: false, isTerminal: false };
const UNLOCKED = { responseLocked: false, awaitingResponsible: false, isTerminal: false };
const TERMINAL = { responseLocked: false, awaitingResponsible: false, isTerminal: true };
const AWAITING = { responseLocked: true, awaitingResponsible: true, isTerminal: false };

describe('ConversationStateBanner', () => {
	it('mostra a espera pela designação do Responsável', () => {
		render(ConversationStateBanner, {
			props: { state: AWAITING, mode: 'tracking', readOnly: true }
		});

		expect(screen.getByText('Aguardando designação do Responsável')).toBeVisible();
		expect(screen.getByText(/Ninguém pode enviar Mensagens/)).toBeVisible();
	});

	it('mostra a resposta bloqueada', () => {
		render(ConversationStateBanner, {
			props: { state: LOCKED, mode: 'tracking', readOnly: true }
		});

		expect(screen.getByText('Sua resposta está bloqueada')).toBeVisible();
		expect(screen.getByText(/precisa liberar a resposta/)).toBeVisible();
		expect(screen.queryByText(/baixar anexos/)).not.toBeInTheDocument();
	});

	it('mostra o estado terminal como somente leitura', () => {
		render(ConversationStateBanner, {
			props: { state: TERMINAL, mode: 'tracking', readOnly: true }
		});

		expect(screen.getByText('Conversa somente para leitura')).toBeVisible();
	});

	it('explica a exceção de moderação no estado terminal', () => {
		render(ConversationStateBanner, {
			props: { state: TERMINAL, mode: 'internal', canManageMessages: true }
		});

		expect(screen.getByText(/remover Mensagens por moderação/)).toBeVisible();
	});

	it('mostra a janela de edição configurada quando a resposta está liberada', () => {
		render(ConversationStateBanner, {
			props: { state: UNLOCKED, mode: 'tracking', readOnly: false }
		});

		expect(screen.getByText(/dentro de 15 minutos/)).toBeVisible();
	});
});
