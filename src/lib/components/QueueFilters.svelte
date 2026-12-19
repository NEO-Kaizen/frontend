<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import Button from './Button.svelte';
	import FilterSelect from './FilterSelect.svelte';
	import Icon from './Icon.svelte';
	import Input from './Input.svelte';
	import type { QueueFiltersState, QueueSortField, QueueSortOrder } from '$lib/types/queue';
	import { monitoringOptions } from '$lib/utils/queue-monitoring';
	import {
		ALL_FILTER,
		DEFAULT_SORT_BY,
		DEFAULT_SORT_ORDER,
		MAX_SEARCH_LENGTH
	} from '$lib/utils/queue-filters';

	const SEARCH_DEBOUNCE_MS = 600;

	type FilterOption = {
		value: string;
		label: string;
	};

	interface Props {
		status: string;
		priority: string;
		assignee: string;
		monitoring?: string;
		showMonitoring?: boolean;
		department: string;
		dateFrom: string;
		dateTo: string;
		sortBy: QueueSortField;
		sortOrder: QueueSortOrder;
		statusOptions: FilterOption[];
		priorityOptions: FilterOption[];
		assigneeOptions: FilterOption[];
		departmentOptions: FilterOption[];
		sortByOptions: FilterOption[];
		sortOrderOptions: FilterOption[];
		onFilterChange: (filters: QueueFiltersState) => void;
		onClear?: () => void;
		search?: string;
		isSearching?: boolean;
		onSearch?: (term: string) => void;
	}

	let {
		status,
		priority,
		assignee,
		monitoring = 'all',
		showMonitoring = false,
		department,
		dateFrom,
		dateTo,
		sortBy,
		sortOrder,
		statusOptions,
		priorityOptions,
		assigneeOptions,
		departmentOptions,
		sortByOptions,
		sortOrderOptions,
		onFilterChange,
		onClear,
		search = '',
		isSearching = false,
		onSearch
	}: Props = $props();

	const uid = $props.id();
	const panelId = `${uid}-filters-popover`;

	function getInitialSearchValue(): string {
		return search;
	}

	const initialSearch = getInitialSearchValue();

	let searchValue = $state(initialSearch);
	let lastSubmitted = initialSearch;
	let debounceTimer: ReturnType<typeof setTimeout> | undefined;

	$effect(() => {
		const next = search;
		if (next !== lastSubmitted) {
			lastSubmitted = next;
			searchValue = next;
		}
	});

	onDestroy(() => clearTimeout(debounceTimer));

	function submitSearch(value: string) {
		clearTimeout(debounceTimer);
		const term = value.trim();
		lastSubmitted = term;
		onSearch?.(term);
	}

	function handleInput() {
		clearTimeout(debounceTimer);
		debounceTimer = setTimeout(() => submitSearch(searchValue), SEARCH_DEBOUNCE_MS);
	}

	function handleSubmit(event?: Event) {
		event?.preventDefault();
		submitSearch(searchValue);
	}

	// --- Popover de filtros -------------------------------------------------
	// Os campos do popover editam um rascunho local: nada navega até Aplicar,
	// e Cancelar/Esc/clique fora descarta o rascunho sem tocar na URL.
	let popoverOpen = $state(false);
	let containerElement = $state<HTMLElement | null>(null);
	let panelElement = $state<HTMLElement | null>(null);
	let triggerElement = $state<HTMLButtonElement | null>(null);

	let draftDepartment = $state(ALL_FILTER);
	let draftMonitoring = $state(ALL_FILTER);
	let draftDateFrom = $state('');
	let draftDateTo = $state('');
	let draftSortBy = $state<QueueSortField>(DEFAULT_SORT_BY);
	let draftSortOrder = $state<QueueSortOrder>(DEFAULT_SORT_ORDER);

	const activeFilterCount = $derived(
		[
			department !== ALL_FILTER,
			showMonitoring && monitoring !== ALL_FILTER,
			dateFrom !== '',
			dateTo !== '',
			sortBy !== DEFAULT_SORT_BY,
			sortOrder !== DEFAULT_SORT_ORDER
		].filter(Boolean).length
	);

	const triggerLabel = $derived(
		activeFilterCount > 0
			? `Filtros, ${activeFilterCount} ${activeFilterCount === 1 ? 'filtro ativo' : 'filtros ativos'}`
			: 'Filtros'
	);

	function syncDraftFromProps() {
		draftDepartment = department;
		draftMonitoring = monitoring;
		draftDateFrom = dateFrom;
		draftDateTo = dateTo;
		draftSortBy = sortBy;
		draftSortOrder = sortOrder;
	}

	async function openFilters() {
		syncDraftFromProps();
		popoverOpen = true;
		await tick();
		// Foco no painel (não no 1º campo): focar um FilterSelect já abre a
		// lista dele. Tab a partir do painel leva ao primeiro campo.
		panelElement?.focus();
	}

	function closeFilters(restoreFocus = true) {
		popoverOpen = false;
		if (restoreFocus) triggerElement?.focus();
	}

	function toggleFilters() {
		if (popoverOpen) {
			closeFilters();
		} else {
			void openFilters();
		}
	}

	function handleWindowKeydown(event: KeyboardEvent) {
		// Um Esc que fechou a lista de um FilterSelect (defaultPrevented)
		// não deve fechar o popover junto.
		if (!popoverOpen || event.key !== 'Escape' || event.defaultPrevented) return;
		event.preventDefault();
		closeFilters();
	}

	function handleWindowPointerDown(event: PointerEvent) {
		if (!popoverOpen || !containerElement) return;
		if (!containerElement.contains(event.target as Node)) {
			popoverOpen = false;
		}
	}

	function cancelPendingSearch() {
		// Aplicar/Limpar com a busca ainda em debounce: o termo não aplicado
		// não pode sobrescrever os filtros; o campo volta ao termo da URL.
		clearTimeout(debounceTimer);
		searchValue = search;
		lastSubmitted = search;
	}

	// Status, Prioridade e Responsável aplicam na hora (ficam fora do popover).
	function emitQuickChange(overrides: Partial<QueueFiltersState>) {
		cancelPendingSearch();
		onFilterChange({
			status,
			priority,
			assignee,
			...(showMonitoring ? { monitoring } : {}),
			department,
			dateFrom,
			dateTo,
			sortBy,
			sortOrder,
			...overrides
		});
	}

	function handleApply(event?: Event) {
		event?.preventDefault();
		cancelPendingSearch();
		closeFilters();
		onFilterChange({
			status,
			priority,
			assignee,
			...(showMonitoring ? { monitoring: draftMonitoring } : {}),
			department: draftDepartment,
			dateFrom: draftDateFrom,
			dateTo: draftDateTo,
			sortBy: draftSortBy,
			sortOrder: draftSortOrder
		});
	}

	function clearFilters() {
		clearTimeout(debounceTimer);
		searchValue = '';
		lastSubmitted = '';
		closeFilters();
		onClear?.();
	}
</script>

<svelte:window onkeydown={handleWindowKeydown} onpointerdown={handleWindowPointerDown} />

<div class="queue-filters">
	<div class="queue-filters__main">
		<div class="filter-item filter-item--search">
			<form onsubmit={handleSubmit} role="search" aria-busy={isSearching}>
				<Input
					type="search"
					label="Buscar"
					aria-label="Buscar por título, conteúdo, protocolo, solicitante ou e-mail"
					placeholder="Título, conteúdo, protocolo, solicitante ou e-mail"
					maxlength={MAX_SEARCH_LENGTH}
					bind:value={searchValue}
					actionIcon="search"
					actionLabel="Buscar"
					oninput={handleInput}
					onAction={handleSubmit}
				/>
			</form>
		</div>

		<div class="queue-filters__quick">
			<FilterSelect
				icon="filterList"
				label="Status"
				ariaLabel="Filtrar por status"
				value={status}
				options={statusOptions}
				clearValue="all"
				onchange={(next) => emitQuickChange({ status: next })}
			/>

			<FilterSelect
				icon="filterList"
				label="Prioridade"
				ariaLabel="Filtrar por prioridade"
				value={priority}
				options={priorityOptions}
				clearValue="all"
				onchange={(next) => emitQuickChange({ priority: next })}
			/>

			<FilterSelect
				icon="filterList"
				label="Responsável"
				ariaLabel="Filtrar por responsável"
				value={assignee}
				options={assigneeOptions}
				clearValue="all"
				onchange={(next) => emitQuickChange({ assignee: next })}
			/>
		</div>

		<div class="queue-filters__actions" bind:this={containerElement}>
			<Button
				variant="outline"
				bind:buttonElement={triggerElement}
				aria-haspopup="dialog"
				aria-expanded={popoverOpen}
				aria-controls={panelId}
				aria-label={triggerLabel}
				onclick={toggleFilters}
			>
				<Icon iconName="filterList" iconSize="md" />
				Filtros
				{#if activeFilterCount > 0}
					<span class="active-badge" aria-hidden="true">{activeFilterCount}</span>
				{/if}
			</Button>

			{#if popoverOpen}
				<form
					id={panelId}
					class="filters-popover"
					role="dialog"
					aria-label="Filtros"
					tabindex="-1"
					bind:this={panelElement}
					onsubmit={handleApply}
				>
					<div class="filters-popover__fields">
						<FilterSelect
							icon="filterList"
							label="Departamento"
							ariaLabel="Filtrar por departamento"
							value={draftDepartment}
							options={departmentOptions}
							clearValue="all"
							onchange={(next) => (draftDepartment = next)}
						/>

						<Input
							type="date"
							label="Data inicial"
							aria-label="Filtrar por data inicial"
							value={draftDateFrom}
							max={draftDateTo || undefined}
							onchange={(event) =>
								(draftDateFrom = (event.currentTarget as HTMLInputElement).value)}
						/>

						<Input
							type="date"
							label="Data final"
							aria-label="Filtrar por data final"
							value={draftDateTo}
							min={draftDateFrom || undefined}
							onchange={(event) => (draftDateTo = (event.currentTarget as HTMLInputElement).value)}
						/>

						<FilterSelect
							label="Ordenar por"
							ariaLabel="Ordenar por"
							value={draftSortBy}
							options={sortByOptions}
							onchange={(next) => (draftSortBy = next as QueueSortField)}
						/>

						<FilterSelect
							label="Direção"
							ariaLabel="Direção da ordenação"
							value={draftSortOrder}
							options={sortOrderOptions}
							onchange={(next) => (draftSortOrder = next as QueueSortOrder)}
						/>

						{#if showMonitoring}
							<FilterSelect
								icon="filterList"
								label="Monitoramento"
								ariaLabel="Filtrar por monitoramento"
								value={draftMonitoring}
								options={monitoringOptions}
								clearValue="all"
								onchange={(next) => (draftMonitoring = next)}
							/>
						{/if}
					</div>

					<div class="filters-popover__footer">
						<Button variant="outline-neutral" onclick={clearFilters}>
							<Icon iconName="close" iconSize="md" />
							Limpar
						</Button>
						<Button variant="outline-neutral" onclick={() => closeFilters()}>Cancelar</Button>
						<Button variant="primary" type="submit">Aplicar</Button>
					</div>
				</form>
			{/if}
		</div>
	</div>
</div>

<style>
	.queue-filters {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		width: 100%;
		padding: var(--spacing-md);
		box-sizing: border-box;
		background-color: var(--white);
		border: 1px solid var(--border-color);
		border-radius: var(--radius-md);
	}

	/* Busca, selects e botão numa única linha; só quebra em telas estreitas. */
	.queue-filters__main {
		display: flex;
		flex-wrap: nowrap;
		align-items: flex-end;
		gap: var(--spacing-sm);
		width: 100%;
	}

	.filter-item--search {
		flex: 1 1 220px;
		min-width: 180px;
	}

	.queue-filters__quick {
		display: flex;
		flex-wrap: nowrap;
		flex: 0 0 auto;
		align-items: flex-end;
		gap: var(--spacing-sm);
		margin-left: auto;
	}

	.queue-filters__quick :global(.filter-select) {
		width: 170px;
	}

	.queue-filters__actions {
		position: relative;
		flex: 0 0 auto;
	}

	.active-badge {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 20px;
		height: 20px;
		padding: 0 var(--spacing-xs);
		box-sizing: border-box;
		border-radius: 9999px;
		background-color: var(--primary-color);
		color: var(--on-primary);
		font: var(--label);
		font-size: 11px;
		line-height: 1;
	}

	.filters-popover {
		position: absolute;
		top: calc(100% + var(--spacing-sm));
		right: 0;
		z-index: 50;
		display: flex;
		flex-direction: column;
		width: min(360px, calc(100vw - var(--spacing-xl)));
		box-sizing: border-box;
		background-color: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-md);
		box-shadow: var(--regular-shadow);
	}

	.filters-popover__fields {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
		min-height: 0;
		padding: var(--spacing-md);
		/* Sem overflow: a lista do FilterSelect precisa sair do painel. */
	}

	.filters-popover__fields :global(.filter-select:focus-within) {
		position: relative;
		z-index: 30;
	}

	.filters-popover__footer {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);
		padding: var(--spacing-sm) var(--spacing-md);
		border-top: var(--border-default);
		flex-shrink: 0;
	}

	.filters-popover__footer :global(button:last-child) {
		margin-left: auto;
	}

	.filters-popover:focus-visible {
		outline: 1px solid var(--secondary-color);
		outline-offset: 2px;
	}

	@media (max-width: 1180px) {
		.queue-filters__main,
		.queue-filters__quick {
			flex-wrap: wrap;
		}

		.queue-filters__quick {
			flex: 1 1 100%;
			margin-left: 0;
		}
	}

	@media (max-width: 900px) {
		.queue-filters__main {
			align-items: stretch;
			flex-direction: column;
		}

		.filter-item--search {
			flex: 1 1 250px;
			width: auto;
		}

		.queue-filters__quick {
			margin-left: 0;
		}

		.queue-filters__actions {
			align-self: flex-end;
		}
	}

	@media (max-width: 560px) {
		.filter-item--search {
			width: 100%;
			flex-basis: auto;
		}

		.queue-filters__actions {
			align-self: stretch;
		}

		.queue-filters__actions :global(button) {
			width: 100%;
		}

		.filters-popover {
			left: 0;
			right: 0;
			width: 100%;
		}
	}
</style>
