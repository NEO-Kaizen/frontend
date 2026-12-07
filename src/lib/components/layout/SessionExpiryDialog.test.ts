import { fireEvent, render, screen } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	continueSession: vi.fn(),
	logoutNow: vi.fn()
}));

vi.mock('$lib/states/session-idle.svelte', () => ({
	sessionIdleState: {
		status: 'warning',
		remainingSeconds: 45,
		continueSession: mocks.continueSession,
		logoutNow: mocks.logoutNow
	}
}));

import SessionExpiryDialog from './SessionExpiryDialog.svelte';

describe('SessionExpiryDialog', () => {
	beforeEach(() => {
		mocks.continueSession.mockReset().mockResolvedValue(true);
		mocks.logoutNow.mockReset().mockResolvedValue(undefined);
	});

	it('expõe um alertdialog acessível com título, descrição e contagem', () => {
		render(SessionExpiryDialog);

		const dialog = screen.getByRole('alertdialog');
		expect(dialog).toHaveAttribute('aria-modal', 'true');
		expect(dialog).toHaveAccessibleName('Sua sessão vai expirar');
		expect(dialog).toHaveTextContent('expirar por inatividade em 45 segundos');
		expect(screen.getByRole('button', { name: 'Continuar sessão' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Sair agora' })).toBeInTheDocument();
	});

	it('anuncia degrau conservador, sem superestimar o restante', () => {
		render(SessionExpiryDialog);

		expect(screen.getByText('Sua sessão vai expirar em 30 segundos.')).toBeInTheDocument();
	});

	it('move o foco para Continuar sessão ao abrir e trava o scroll', () => {
		const { unmount } = render(SessionExpiryDialog);

		expect(screen.getByRole('button', { name: 'Continuar sessão' })).toHaveFocus();
		expect(document.body.style.overflow).toBe('hidden');

		unmount();
		expect(document.body.style.overflow).toBe('');
	});

	it('mantém o foco preso no diálogo, inclusive quando estava fora dele', () => {
		// jsdom não calcula layout: sem este stub o filtro getClientRects do
		// trap (igual ao do Modal) descarta todos os botões.
		const rects = vi
			.spyOn(Element.prototype, 'getClientRects')
			.mockReturnValue([{}] as unknown as DOMRectList);
		render(SessionExpiryDialog);

		const outside = document.createElement('button');
		document.body.appendChild(outside);
		outside.focus();

		fireEvent.keyDown(window, { key: 'Tab' });

		expect(screen.getByRole('button', { name: 'Continuar sessão' })).toHaveFocus();
		outside.remove();
		rects.mockRestore();
	});

	it('não fecha com Escape nem deixa um listener irmão (modal) fechar', () => {
		// Modal, AppShell e outros escutam Escape em bubble no mesmo window.
		const modalHandler = vi.fn();
		window.addEventListener('keydown', modalHandler);

		render(SessionExpiryDialog);

		const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
		window.dispatchEvent(event);

		expect(event.defaultPrevented).toBe(true);
		expect(modalHandler).not.toHaveBeenCalled();
		expect(screen.getByRole('alertdialog')).toBeInTheDocument();

		window.removeEventListener('keydown', modalHandler);
	});

	it('continua a sessão e encerra ao sair agora', async () => {
		render(SessionExpiryDialog);

		await fireEvent.click(screen.getByRole('button', { name: 'Continuar sessão' }));
		expect(mocks.continueSession).toHaveBeenCalledTimes(1);

		fireEvent.click(screen.getByRole('button', { name: 'Sair agora' }));
		expect(mocks.logoutNow).toHaveBeenCalledTimes(1);
	});

	it('exibe erro e mantém o diálogo quando a renovação falha', async () => {
		mocks.continueSession.mockResolvedValue(false);
		render(SessionExpiryDialog);

		await fireEvent.click(screen.getByRole('button', { name: 'Continuar sessão' }));

		expect(screen.getByRole('alert')).toHaveTextContent(
			'Não foi possível renovar a sessão. Tente novamente.'
		);
		expect(screen.getByRole('alertdialog')).toBeInTheDocument();
	});
});
