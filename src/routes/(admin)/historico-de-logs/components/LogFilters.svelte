<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import FilterSelect from '$lib/components/FilterSelect.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Input from '$lib/components/Input.svelte';
	import { AUDIT_ACTION_OPTIONS, AUDIT_ENTITY_OPTIONS } from '$lib/audit/audit-labels';
	import type { LogFiltersState } from '$lib/types/audit';

	const ALL = 'all';
	const SEARCH_DEBOUNCE_MS = 600;
	const MAX_SEARCH_LENGTH = 200;

	const entityOptions = [
		{ value: ALL, label: 'Todos os tipos' },
		...AUDIT_ENTITY_OPTIONS.map(({ value, label }) => ({ value, label }))
	];
	const orderOptions = [
		{ value: 'desc', label: 'Mais recentes primeiro' },
		{ value: 'asc', label: 'Mais antigos primeiro' }
	];

	interface Props {
		filters: LogFiltersState;
		search?: string;
		isSearching?: boolean;
		onSearch?: (term: string) => void;
		onFilterChange: (filters: LogFiltersState) => void;
		onClear?: () => void;
	}

	let {
		filters,
		search = '',
		isSearching = false,
		onSearch,
		onFilterChange,
		onClear
	}: Props = $props();

	// A ação ativa pode estar fora do vocabulário conhecido (ação futura): ela
	// continua selecionável para não ser descartada em silêncio ao aplicar.
	const actionOptions = $derived([
		{ value: ALL, label: 'Todas as ações' },
		...(filters.actionType &&
		!AUDIT_ACTION_OPTIONS.some(({ value }) => value === filters.actionType)
			? [{ value: filters.actionType, label: filters.actionType }]
			: []),
		...AUDIT_ACTION_OPTIONS
	]);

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

	// Debounce: a busca só consulta o servidor 600 ms após a última tecla,
	// evitando uma requisição por caractere digitado.
	function handleInput() {
		clearTimeout(debounceTimer);
		debounceTimer = setTimeout(() => submitSearch(searchValue), SEARCH_DEBOUNCE_MS);
	}

	function handleSubmit(event?: Event) {
		event?.preventDefault();
		submitSearch(searchValue);
	}

	// --- Campo Usuário (fora do popover) --------------------------------------
	// Mesmo debounce da busca: só consulta o servidor após 600 ms sem digitar.
	const initialUser = filters.user ?? '';
	let userValue = $state(initialUser);
	let lastSubmittedUser = initialUser;
	let userTimer: ReturnType<typeof setTimeout> | undefined;

	$effect(() => {
		const next = filters.user ?? '';
		if (next !== lastSubmittedUser) {
			lastSubmittedUser = next;
			userValue = next;
		}
	});

	onDestroy(() => clearTimeout(userTimer));

	function submitUser(value: string) {
		clearTimeout(userTimer);
		const term = value.trim();
		lastSubmittedUser = term;
		onFilterChange({ ...filters, user: term || undefined });
	}

	function handleUserInput() {
		clearTimeout(userTimer);
		userTimer = setTimeout(() => submitUser(userValue), SEARCH_DEBOUNCE_MS);
	}

	function handleUserSubmit(event?: Event) {
		event?.preventDefault();
		submitUser(userValue);
	}

	// --- Popover de filtros -------------------------------------------------
	// Os campos editam um rascunho local: nada navega até Aplicar, e
	// Cancelar/Esc/clique fora descarta o rascunho sem tocar na URL.
	let popoverOpen = $state(false);
	let containerElement = $state<HTMLElement | null>(null);
	let panelElement = $state<HTMLElement | null>(null);
	let triggerElement = $state<HTMLButtonElement | null>(null);

	let draftFrom = $state('');
	let draftTo = $state('');
	let draftActionType = $state(ALL);
	let draftEntityType = $state(ALL);
	let draftOrder = $state<'asc' | 'desc'>('desc');
	let dateError = $state('');

	const activeFilterCount = $derived(
		[
			filters.from,
			filters.to,
			filters.actionType,
			filters.entityType,
			filters.order === 'asc' ? 'asc' : ''
		].filter(Boolean).length
	);

	const triggerLabel = $derived(
		activeFilterCount > 0
			? `Filtros, ${activeFilterCount} ${activeFilterCount === 1 ? 'filtro ativo' : 'filtros ativos'}`
			: 'Filtros'
	);

	function syncDraftFromProps() {
		draftFrom = filters.from ?? '';
		draftTo = filters.to ?? '';
		draftActionType = filters.actionType ?? ALL;
		draftEntityType = filters.entityType ?? ALL;
		draftOrder = filters.order === 'asc' ? 'asc' : 'desc';
		dateError = '';
	}

	async function openFilters() {
		syncDraftFromProps();
		popoverOpen = true;
		await tick();
		// Foco no painel (não no 1º campo): focar um FilterSelect já abre a lista.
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

	function handleApply(event?: Event) {
		event?.preventDefault();

		if (draftFrom && draftTo && draftFrom > draftTo) {
			dateError = 'A data final deve ser igual ou posterior à data inicial.';
			return;
		}

		// Aplicar com a busca ainda em debounce: o termo não aplicado não pode
		// sobrescrever os filtros; o campo volta ao termo da URL.
		clearTimeout(debounceTimer);
		clearTimeout(userTimer);
		searchValue = search;
		lastSubmitted = search;
		userValue = filters.user ?? '';
		lastSubmittedUser = filters.user ?? '';

		closeFilters();
		onFilterChange({
			user: filters.user,
			from: draftFrom || undefined,
			to: draftTo || undefined,
			actionType: draftActionType === ALL ? undefined : draftActionType,
			entityType:
				draftEntityType === ALL ? undefined : (draftEntityType as LogFiltersState['entityType']),
			order: draftOrder
		});
	}

	function clearFilters() {
		clearTimeout(debounceTimer);
		clearTimeout(userTimer);
		userValue = '';
		lastSubmittedUser = '';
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
					aria-label="Buscar nos logs por usuário, ação, protocolo ou nota"
					placeholder="Usuário, ação, protocolo ou nota"
					maxlength={MAX_SEARCH_LENGTH}
					bind:value={searchValue}
					actionIcon="search"
					actionLabel="Buscar"
					oninput={handleInput}
					onAction={handleSubmit}
				/>
			</form>
		</div>

		<div class="filter-item filter-item--user">
			<form onsubmit={handleUserSubmit} role="search">
				<Input
					type="search"
					label="Usuário"
					aria-label="Filtrar por nome do usuário"
					placeholder="Nome do usuário"
					maxlength={MAX_SEARCH_LENGTH}
					bind:value={userValue}
					actionIcon="search"
					actionLabel="Filtrar por usuário"
					oninput={handleUserInput}
					onAction={handleUserSubmit}
				/>
			</form>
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
						<Input
							type="date"
							label="Data inicial"
							aria-label="Filtrar por data inicial"
							value={draftFrom}
							max={draftTo || undefined}
							onchange={(event) => {
								draftFrom = (event.currentTarget as HTMLInputElement).value;
								dateError = '';
							}}
						/>

						<Input
							type="date"
							label="Data final"
							aria-label="Filtrar por data final"
							value={draftTo}
							min={draftFrom || undefined}
							error={dateError}
							onchange={(event) => {
								draftTo = (event.currentTarget as HTMLInputElement).value;
								dateError = '';
							}}
						/>

						<FilterSelect
							icon="filterList"
							label="Tipo de ação"
							ariaLabel="Filtrar por tipo de ação"
							value={draftActionType}
							options={actionOptions}
							clearValue={ALL}
							onchange={(next) => (draftActionType = next)}
						/>

						<FilterSelect
							icon="filterList"
							label="Tipo de log"
							ariaLabel="Filtrar por tipo de log"
							value={draftEntityType}
							options={entityOptions}
							clearValue={ALL}
							onchange={(next) => (draftEntityType = next)}
						/>

						<FilterSelect
							label="Ordenar por data"
							ariaLabel="Ordenar por data"
							value={draftOrder}
							options={orderOptions}
							onchange={(next) => (draftOrder = next as 'asc' | 'desc')}
						/>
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

	.queue-filters__main {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--spacing-sm);
		width: 100%;
	}

	.filter-item--search {
		flex: 1 1 300px;
		width: 300px;
		min-width: 0;
	}

	.filter-item--user {
		flex: 0 1 240px;
		min-width: 0;
	}

	.queue-filters__actions {
		position: relative;
		flex: 0 0 auto;
		margin-left: auto;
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

	@media (max-width: 900px) {
		.queue-filters__main {
			align-items: stretch;
			flex-direction: column;
		}

		.filter-item--search {
			flex: 1 1 250px;
			width: auto;
		}

		.queue-filters__actions {
			margin-left: 0;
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
