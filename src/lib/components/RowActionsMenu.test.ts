import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import RowActionsMenu, { type RowAction } from './RowActionsMenu.svelte';

const LABEL = 'Ações da solicitação MAAT-8K3P-9X2M';

function action(overrides: Partial<RowAction> = {}): RowAction {
	return { key: 'download', label: 'Baixar anexos', onselect: vi.fn(), ...overrides };
}

function renderMenu(actions: RowAction[]) {
	render(RowActionsMenu, { props: { label: LABEL, actions } });
	return screen.getByRole('button', { name: LABEL });
}

describe('RowActionsMenu — teclado e foco', () => {
	it('abre pelo clique e foca o primeiro item', async () => {
		const trigger = renderMenu([action()]);

		await fireEvent.click(trigger);

		expect(trigger).toHaveAttribute('aria-expanded', 'true');
		await waitFor(() =>
			expect(screen.getByRole('menuitem', { name: /Baixar anexos/ })).toHaveFocus()
		);
	});

	it('com a única ação desabilitada (/acompanhar anônimo), foca o item e fecha com Esc', async () => {
		const trigger = renderMenu([
			action({ disabled: true, hint: 'Entre com sua conta para baixar os anexos.' })
		]);

		await fireEvent.click(trigger);
		const item = screen.getByRole('menuitem', { name: /Baixar anexos/ });
		await waitFor(() => expect(item).toHaveFocus());
		expect(item).toHaveAttribute('aria-disabled', 'true');
		expect(item).toHaveTextContent('Entre com sua conta para baixar os anexos.');

		await fireEvent.keyDown(item, { key: 'Escape' });

		expect(screen.queryByRole('menu')).not.toBeInTheDocument();
		expect(trigger).toHaveFocus();
	});

	it('Esc no gatilho também fecha o menu', async () => {
		const trigger = renderMenu([action()]);

		await fireEvent.click(trigger);
		trigger.focus();
		await fireEvent.keyDown(trigger, { key: 'Escape' });

		expect(screen.queryByRole('menu')).not.toBeInTheDocument();
	});

	it('setas no gatilho abrem o menu e setas no menu circulam entre os itens', async () => {
		const trigger = renderMenu([
			action({ key: 'a', label: 'Primeira' }),
			action({ key: 'b', label: 'Segunda', disabled: true })
		]);

		await fireEvent.keyDown(trigger, { key: 'ArrowDown' });
		const first = screen.getByRole('menuitem', { name: 'Primeira' });
		const second = screen.getByRole('menuitem', { name: /Segunda/ });
		await waitFor(() => expect(first).toHaveFocus());

		await fireEvent.keyDown(first, { key: 'ArrowDown' });
		expect(second).toHaveFocus();

		await fireEvent.keyDown(second, { key: 'ArrowDown' });
		expect(first).toHaveFocus();

		await fireEvent.keyDown(first, { key: 'ArrowUp' });
		expect(second).toHaveFocus();
	});

	it('ArrowUp no gatilho abre focando o último item', async () => {
		const trigger = renderMenu([
			action({ key: 'a', label: 'Primeira' }),
			action({ key: 'b', label: 'Segunda' })
		]);

		await fireEvent.keyDown(trigger, { key: 'ArrowUp' });

		await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Segunda' })).toHaveFocus());
	});
});

describe('RowActionsMenu — seleção', () => {
	it('selecionar uma ação executa e fecha o menu', async () => {
		const onselect = vi.fn();
		const trigger = renderMenu([action({ onselect })]);

		await fireEvent.click(trigger);
		await fireEvent.click(screen.getByRole('menuitem', { name: /Baixar anexos/ }));

		expect(onselect).toHaveBeenCalledTimes(1);
		expect(screen.queryByRole('menu')).not.toBeInTheDocument();
	});

	it('ação desabilitada não executa e mantém o menu aberto', async () => {
		const onselect = vi.fn();
		const trigger = renderMenu([action({ onselect, disabled: true, hint: 'Motivo.' })]);

		await fireEvent.click(trigger);
		await fireEvent.click(screen.getByRole('menuitem', { name: /Baixar anexos/ }));

		expect(onselect).not.toHaveBeenCalled();
		expect(screen.getByRole('menu')).toBeInTheDocument();
	});

	it('clique fora fecha o menu', async () => {
		const trigger = renderMenu([action()]);

		await fireEvent.click(trigger);
		await fireEvent.pointerDown(document.body);

		expect(screen.queryByRole('menu')).not.toBeInTheDocument();
	});
});
