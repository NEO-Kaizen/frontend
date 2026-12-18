import { fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LogFilters from './LogFilters.svelte';

function renderFilters(overrides: Record<string, unknown> = {}) {
	const onSearch = vi.fn();
	const onClear = vi.fn();
	const onFilterChange = vi.fn();

	render(LogFilters, {
		props: { filters: { order: 'desc' }, onSearch, onClear, onFilterChange, ...overrides }
	});

	return { onSearch, onClear, onFilterChange };
}

const searchInput = () => screen.getByRole('searchbox', { name: /Buscar nos logs/ });
const openFilters = () => fireEvent.click(screen.getByRole('button', { name: /^Filtros/ }));

describe('LogFilters', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('debounce envia apenas o último termo após 600 ms', async () => {
		const { onSearch } = renderFilters();

		await fireEvent.input(searchInput(), { target: { value: 'ab' } });
		await fireEvent.input(searchInput(), { target: { value: 'abc' } });

		await vi.advanceTimersByTimeAsync(599);
		expect(onSearch).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);

		expect(onSearch).toHaveBeenCalledTimes(1);
		expect(onSearch).toHaveBeenCalledWith('abc');
	});

	it('os filtros ficam escondidos até abrir o popover', async () => {
		renderFilters();

		expect(screen.queryByRole('dialog', { name: 'Filtros' })).toBeNull();
		await openFilters();
		expect(screen.getByRole('dialog', { name: 'Filtros' })).toBeInTheDocument();
	});

	it('Usuário fica fora do popover e usa o mesmo debounce de 600 ms', async () => {
		const { onFilterChange } = renderFilters({ filters: { order: 'asc', from: '2026-12-01' } });
		const user = screen.getByLabelText('Filtrar por nome do usuário');

		await fireEvent.input(user, { target: { value: 'An' } });
		await fireEvent.input(user, { target: { value: ' Ana ' } });
		await vi.advanceTimersByTimeAsync(599);
		expect(onFilterChange).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);

		expect(onFilterChange).toHaveBeenCalledTimes(1);
		expect(onFilterChange).toHaveBeenCalledWith({
			order: 'asc',
			from: '2026-12-01',
			user: 'Ana'
		});

		await openFilters();
		expect(screen.getByRole('dialog', { name: 'Filtros' })).not.toContainElement(user);
	});

	it('Aplicar envia o rascunho; Cancelar descarta sem notificar', async () => {
		const { onFilterChange } = renderFilters();

		await openFilters();
		await fireEvent.change(screen.getByLabelText('Filtrar por data inicial'), {
			target: { value: '2026-12-01' }
		});
		await fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
		expect(onFilterChange).not.toHaveBeenCalled();

		await openFilters();
		expect(screen.getByLabelText('Filtrar por data inicial')).toHaveValue('');
		await fireEvent.change(screen.getByLabelText('Filtrar por data inicial'), {
			target: { value: '2026-12-01' }
		});
		await fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));

		expect(onFilterChange).toHaveBeenCalledWith(
			expect.objectContaining({ from: '2026-12-01', order: 'desc', user: undefined })
		);
	});

	it('rejeita data final anterior à inicial', async () => {
		const { onFilterChange } = renderFilters({ filters: { order: 'desc', from: '2026-12-10' } });

		await openFilters();
		const to = screen.getByLabelText('Filtrar por data final');
		to.removeAttribute('min');
		await fireEvent.change(to, { target: { value: '2026-12-01' } });
		await fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));

		expect(onFilterChange).not.toHaveBeenCalled();
	});

	it('Limpar dispara onClear', async () => {
		const { onClear } = renderFilters({ filters: { order: 'desc', user: 'Ana' } });

		await openFilters();
		await fireEvent.click(screen.getByRole('button', { name: /Limpar/ }));

		expect(onClear).toHaveBeenCalledTimes(1);
	});

	it('mostra a contagem de filtros ativos no botão', () => {
		renderFilters({ filters: { order: 'asc', user: 'Ana', from: '2026-12-01' } });

		// `user` não conta: o campo fica fora do popover.
		expect(screen.getByRole('button', { name: 'Filtros, 2 filtros ativos' })).toBeInTheDocument();
	});

	it('lista as ações de Conversa no filtro Tipo de ação', async () => {
		Element.prototype.scrollIntoView = vi.fn();
		renderFilters();

		await openFilters();
		await fireEvent.focus(screen.getByLabelText('Filtrar por tipo de ação'));

		expect(screen.getByRole('option', { name: 'Mensagem da conversa criada' })).toBeInTheDocument();
	});
});
