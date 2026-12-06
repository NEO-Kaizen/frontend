import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';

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
	it('expõe um alertdialog acessível com título, descrição e contagem', () => {
		render(SessionExpiryDialog);

		const dialog = screen.getByRole('alertdialog');
		expect(dialog).toHaveAttribute('aria-modal', 'true');
		expect(dialog).toHaveAccessibleName('Sua sessão vai expirar');
		expect(dialog).toHaveTextContent('expirar por inatividade em 45 segundos');
		expect(screen.getByRole('button', { name: 'Continuar sessão' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Sair agora' })).toBeInTheDocument();
	});

	it('move o foco para Continuar sessão ao abrir', () => {
		render(SessionExpiryDialog);

		expect(screen.getByRole('button', { name: 'Continuar sessão' })).toHaveFocus();
	});

	it('mantém o foco preso no diálogo', () => {
		render(SessionExpiryDialog);

		const buttons = screen.getAllByRole('button');
		buttons[buttons.length - 1].focus();

		fireEvent.keyDown(window, { key: 'Tab' });

		expect(buttons[0]).toHaveFocus();
	});

	it('continua a sessão e encerra ao sair agora', async () => {
		mocks.continueSession.mockResolvedValue(undefined);
		render(SessionExpiryDialog);

		await fireEvent.click(screen.getByRole('button', { name: 'Continuar sessão' }));
		expect(mocks.continueSession).toHaveBeenCalledTimes(1);

		fireEvent.click(screen.getByRole('button', { name: 'Sair agora' }));
		expect(mocks.logoutNow).toHaveBeenCalledTimes(1);
	});
});
