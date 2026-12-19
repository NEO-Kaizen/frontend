import { fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import QueueFilters from './QueueFilters.svelte';

const options = [
	{ value: 'all', label: 'Todos' },
	{ value: 'Em andamento', label: 'Em andamento' }
];

function renderFilters(isSearching = false, overrides: Record<string, unknown> = {}) {
	const onSearch = vi.fn();
	const onClear = vi.fn();
	const onFilterChange = vi.fn();

	const { rerender } = render(QueueFilters, {
		props: {
			status: 'all',
			priority: 'all',
			assignee: 'all',
			department: 'all',
			dateFrom: '',
			dateTo: '',
			sortBy: 'createdAt',
			sortOrder: 'desc',
			statusOptions: options,
			priorityOptions: options,
			assigneeOptions: options,
			departmentOptions: options,
			sortByOptions: options,
			sortOrderOptions: options,
			onFilterChange,
			onClear,
			onSearch,
			isSearching,
			...overrides
		}
	});

	return { onSearch, onClear, onFilterChange, rerender };
}

function searchInput() {
	return screen.getByRole('searchbox', {
		name: 'Buscar por título, conteúdo, protocolo, solicitante ou e-mail'
	});
}

async function openFilters() {
	await fireEvent.click(screen.getByRole('button', { name: /^Filtros/ }));
}

describe('QueueFilters — estabilidade da busca', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('debounce envia apenas o último termo digitado após 600 ms', async () => {
		const { onSearch } = renderFilters();

		await fireEvent.input(searchInput(), { target: { value: 'Primeiro termo' } });
		await fireEvent.input(searchInput(), { target: { value: 'MAAT' } });

		expect(onSearch).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(599);
		expect(onSearch).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);

		expect(onSearch).toHaveBeenCalledTimes(1);
		expect(onSearch).toHaveBeenCalledWith('MAAT');
	});

	it('ação de buscar envia imediatamente e cancela o timer pendente', async () => {
		const { onSearch } = renderFilters();

		await fireEvent.input(searchInput(), { target: { value: 'Protocolo' } });
		await fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));

		expect(onSearch).toHaveBeenCalledTimes(1);
		expect(onSearch).toHaveBeenCalledWith('Protocolo');
		await vi.advanceTimersByTimeAsync(600);
		expect(onSearch).toHaveBeenCalledTimes(1);
	});

	it('mantém o campo focado e habilitado durante a busca', async () => {
		const { rerender } = renderFilters();
		const input = searchInput();

		input.focus();
		expect(document.activeElement).toBe(input);

		await rerender({ isSearching: true });

		expect(screen.getByRole('search')).toHaveAttribute('aria-busy', 'true');
		expect(searchInput()).not.toBeDisabled();
		expect(document.activeElement).toBe(searchInput());
	});

	it('aplicar os filtros cancela o debounce pendente da busca', async () => {
		const { onSearch, onFilterChange } = renderFilters();

		await fireEvent.input(searchInput(), { target: { value: 'Termo pendente' } });
		await openFilters();
		await fireEvent.change(screen.getByLabelText('Filtrar por data inicial'), {
			target: { value: '2026-01-01' }
		});

		expect(onFilterChange).not.toHaveBeenCalled();
		await fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));

		expect(onFilterChange).toHaveBeenCalledTimes(1);
		expect(onFilterChange).toHaveBeenCalledWith({
			status: 'all',
			priority: 'all',
			assignee: 'all',
			department: 'all',
			dateFrom: '2026-01-01',
			dateTo: '',
			sortBy: 'createdAt',
			sortOrder: 'desc'
		});
		expect(searchInput()).toHaveValue('');
		await vi.advanceTimersByTimeAsync(600);
		expect(onSearch).not.toHaveBeenCalled();
	});

	it('limpar filtros dentro do popover cancela a busca pendente', async () => {
		const { onSearch, onClear } = renderFilters();
		const input = searchInput();

		await fireEvent.input(input, { target: { value: 'Termo pendente' } });
		await openFilters();
		await fireEvent.click(screen.getByRole('button', { name: 'Limpar' }));

		expect(onClear).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(600);
		expect(onSearch).not.toHaveBeenCalled();
		expect(input).toHaveValue('');
	});
});

describe('QueueFilters — popover de filtros', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('mostra a contagem de filtros ativos no botão', async () => {
		renderFilters(false, { department: 'TI', dateFrom: '2026-01-01' });

		const trigger = screen.getByRole('button', { name: 'Filtros, 2 filtros ativos' });
		expect(trigger.textContent).toContain('2');
	});

	it('alterar o rascunho não aplica nada até clicar em Aplicar', async () => {
		const { onFilterChange } = renderFilters();

		await openFilters();
		await fireEvent.change(screen.getByLabelText('Filtrar por data inicial'), {
			target: { value: '2026-02-01' }
		});
		await vi.advanceTimersByTimeAsync(600);

		expect(onFilterChange).not.toHaveBeenCalled();
	});

	it('Cancelar descarta o rascunho e reabrir mostra os valores aplicados', async () => {
		const { onFilterChange } = renderFilters();

		await openFilters();
		await fireEvent.change(screen.getByLabelText('Filtrar por data inicial'), {
			target: { value: '2026-02-01' }
		});
		await fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

		expect(onFilterChange).not.toHaveBeenCalled();
		expect(screen.queryByRole('dialog', { name: 'Filtros' })).toBeNull();

		await openFilters();
		expect(screen.getByLabelText('Filtrar por data inicial')).toHaveValue('');
	});

	it('Escape fecha o popover sem aplicar', async () => {
		const { onFilterChange } = renderFilters();

		await openFilters();
		await fireEvent.keyDown(window, { key: 'Escape' });

		expect(screen.queryByRole('dialog', { name: 'Filtros' })).toBeNull();
		expect(onFilterChange).not.toHaveBeenCalled();
	});

	it('Status, Prioridade e Responsável ficam fora do popover; datas ficam dentro', async () => {
		renderFilters();

		expect(screen.getByLabelText('Filtrar por status')).toBeInTheDocument();
		expect(screen.getByLabelText('Filtrar por prioridade')).toBeInTheDocument();
		expect(screen.getByLabelText('Filtrar por responsável')).toBeInTheDocument();
		expect(screen.queryByLabelText('Filtrar por data inicial')).toBeNull();

		await openFilters();

		const dialog = screen.getByRole('dialog', { name: 'Filtros' });
		expect(dialog).toBeInTheDocument();
		expect(dialog).not.toContainElement(screen.getByLabelText('Filtrar por status'));
		expect(screen.getByLabelText('Filtrar por data inicial')).toBeInTheDocument();
	});

	it('trocar o Status aplica na hora, sem abrir o popover', async () => {
		// jsdom não implementa scrollIntoView (usado pela lista do FilterSelect).
		Element.prototype.scrollIntoView = vi.fn();
		const { onFilterChange } = renderFilters();

		await fireEvent.focus(screen.getByLabelText('Filtrar por status'));
		await fireEvent.click(screen.getByRole('option', { name: 'Em andamento' }));

		expect(onFilterChange).toHaveBeenCalledTimes(1);
		expect(onFilterChange).toHaveBeenCalledWith(
			expect.objectContaining({ status: 'Em andamento', priority: 'all', assignee: 'all' })
		);
	});
});

describe('QueueFilters — monitoramento RF01', () => {
	it('oferece filtros objetivos no popover, sem o agregado de atenção', async () => {
		const { onFilterChange } = renderFilters(false, {
			showMonitoring: true,
			monitoring: 'stopped'
		});
		await openFilters();

		expect(screen.getByLabelText('Filtrar por monitoramento')).toBeInTheDocument();
		expect(screen.queryByText('Requerem atenção')).not.toBeInTheDocument();

		await fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
		expect(onFilterChange).toHaveBeenCalledWith(expect.objectContaining({ monitoring: 'stopped' }));
	});

	it('não inclui monitoramento no estado quando o recurso não é exibido', async () => {
		const { onFilterChange } = renderFilters();
		await openFilters();
		await fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
		expect(onFilterChange.mock.calls[0]?.[0]).not.toHaveProperty('monitoring');
	});
});
