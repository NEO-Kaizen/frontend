import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import ConversationComposer from './ConversationComposer.svelte';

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
});
