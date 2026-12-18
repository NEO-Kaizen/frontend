import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import { mockInternalRequestDetails } from '$lib/mocks/requests.mock';
import QuickActions from './QuickActions.svelte';

vi.mock('$env/dynamic/public', () => ({
	env: { PUBLIC_API_URL: 'http://localhost:3000' }
}));

if (!Element.prototype.animate) {
	Object.defineProperty(Element.prototype, 'animate', {
		configurable: true,
		value: () => ({ cancel: () => {}, playState: 'finished', currentTime: 0 })
	});
}

const solicitation = mockInternalRequestDetails[0];

describe('QuickActions', () => {
	it('abre o modal de Prazo de Atendimento pela ação rápida', async () => {
		const onAction = vi.fn();

		render(QuickActions, {
			props: {
				solicitation,
				onAction
			}
		});

		await fireEvent.click(screen.getByRole('button', { name: 'Abrir ações rápidas' }));
		const slaAction = await screen.findByRole('button', { name: /Prazo de Atendimento/ });

		expect(slaAction).toBeInTheDocument();

		await fireEvent.click(slaAction);

		expect(onAction).toHaveBeenCalledWith('sla');
		expect(screen.getByRole('button', { name: 'Abrir ações rápidas' })).toHaveAttribute(
			'aria-expanded',
			'false'
		);
	});
});
