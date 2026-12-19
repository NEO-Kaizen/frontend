<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { onDestroy } from 'svelte';
	import { navigating, page } from '$app/state';
	import { resolve } from '$app/paths';
	import { SvelteMap, SvelteURLSearchParams } from 'svelte/reactivity';

	import Button from '$lib/components/Button.svelte';
	import ExportDialog from '$lib/components/ExportDialog.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import NotFoundState from '$lib/components/NotFoundState.svelte';
	import Pagination from '$lib/components/tables/Pagination.svelte';
	import {
		AUDIT_ACTION_OPTIONS,
		AUDIT_ENTITY_OPTIONS,
		getActionLabel
	} from '$lib/audit/audit-labels';
	import { exportAuditLogsXlsx } from '$lib/services/audit-history.service';
	import { has } from '$lib/services/access.service';
	import { canViewSensitiveExportFields } from '$lib/utils/permission-checks';

	import type { ExportFilterField, ExportFilterOption } from '$lib/types/export';
	import LogDetailModal from './components/LogDetailModal.svelte';
	import LogsTable from './components/LogsTable.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const logsPath = resolve('/(admin)/historico-de-logs');

	const isFetching = $derived(navigating.to?.route?.id === page.route.id);

	const result = $derived(data.result);
	const logs = $derived(result.ok ? result.data.items : []);
	const total = $derived(result.ok ? result.data.total : 0);
	const limit = $derived(result.ok ? result.data.limit : data.pageSize);
	const currentPage = $derived(result.ok ? result.data.page : data.page);
	const totalPages = $derived(limit > 0 ? Math.ceil(total / limit) : 0);
	const loadError = $derived(result.ok ? '' : result.error.message);
	const canExport = $derived(has('audit:read', data.user));
	const canViewSensitiveFields = $derived(canViewSensitiveExportFields(data.user));

	let isExportDialogOpen = $state(false);

	let dateError = $state('');
	let filterReset = $state(0);
	const filters = $derived(data.filters);
	const formKey = $derived(
		JSON.stringify([
			filters.from,
			filters.to,
			filters.actionType,
			filters.entityType,
			filters.order,
			filterReset
		])
	);
	let unappliedFormKey = $state('');
	const hasUnappliedFilters = $derived(unappliedFormKey === formKey);

	const advancedFilterKeys = ['from', 'to', 'actionType', 'entityType', 'order'] as const;

	let searchTerm = $state('');
	let userTerm = $state('');
	let isFilterPanelOpen = $state(false);
	let isQuickSearchPending = $state(false);
	let isQuickSearchDirty = $state(false);
	let quickSearchRevision = 0;
	let quickSearchTimer: ReturnType<typeof setTimeout> | undefined;

	$effect(() => {
		if (isQuickSearchDirty) return;

		searchTerm = filters.search ?? '';
		userTerm = filters.user ?? '';
	});

	onDestroy(() => {
		if (quickSearchTimer !== undefined) clearTimeout(quickSearchTimer);
	});

	const entityOptions = [
		{ value: 'all', label: 'Todos os tipos' },
		...AUDIT_ENTITY_OPTIONS.map((option) => ({ value: option.value, label: option.label }))
	];

	// A lista do backend traz os atores distintos visíveis para o recorte atual
	// (independente da página); o fallback cobre mocks/respostas antigas sem `actors`.
	const actorOptions = $derived.by<ExportFilterOption[]>(() => {
		const actors = new SvelteMap<string, string>();
		const sourceActors = result.ok ? result.data.actors : undefined;

		if (sourceActors) {
			for (const actor of sourceActors) {
				actors.set(String(actor.userId), actor.displayName ?? `Usuário ${actor.userId}`);
			}
		} else {
			for (const log of logs) {
				if (log.actor.kind === 'user' && log.actor.userId !== null) {
					actors.set(
						String(log.actor.userId),
						log.actor.displayName ?? `Usuário ${log.actor.userId}`
					);
				}
			}
		}

		return [
			{ value: 'all', label: 'Todos os usuários' },
			...[...actors.entries()]
				.sort((a, b) => a[1].localeCompare(b[1]))
				.map(([value, label]) => ({ value, label }))
		];
	});

	const exportFilterFields = $derived<ExportFilterField[]>([
		{ key: 'entityType', label: 'Tipo de log', kind: 'select', options: entityOptions },
		{ key: 'actorId', label: 'Usuário (ator)', kind: 'select', options: actorOptions }
	]);

	let selectedAuditId = $state<number | null>(null);

	const startItem = $derived(total === 0 ? 0 : (currentPage - 1) * limit + 1);
	const endItem = $derived(Math.min(currentPage * limit, total));

	function buildParams(overrides: Record<string, string | null>): string {
		const params = new SvelteURLSearchParams(page.url.searchParams);

		for (const [key, value] of Object.entries(overrides)) {
			if (value === null) {
				params.delete(key);
			} else {
				params.set(key, value);
			}
		}

		const query = params.toString();

		return query ? `?${query}` : '';
	}

	function goToPage(nextPage: number) {
		const target = `${logsPath}${buildParams({
			page: nextPage > 1 ? String(nextPage) : null
		})}`;

		// Plugin não aceita query string após resolve() (eslint-plugin-svelte#1327);
		// a navegação é validada em runtime pelo SvelteKit.
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		void goto(target, { keepFocus: true, noScroll: true, replaceState: true });
	}

	function readFilterForm(form: HTMLFormElement): SvelteURLSearchParams {
		const params = new SvelteURLSearchParams();
		for (const [name, value] of new FormData(form)) {
			if (typeof value === 'string' && value.trim()) params.set(name, value.trim());
		}
		return params;
	}

	function scheduleQuickSearch() {
		if (quickSearchTimer !== undefined) clearTimeout(quickSearchTimer);

		const revision = ++quickSearchRevision;
		isQuickSearchDirty = true;
		isQuickSearchPending = true;

		quickSearchTimer = setTimeout(() => {
			const params = new SvelteURLSearchParams(page.url.searchParams);
			const search = searchTerm.trim();
			const user = userTerm.trim();

			if (search) params.set('search', search);
			else params.delete('search');

			if (user) params.set('user', user);
			else params.delete('user');

			params.delete('page');

			const query = params.toString();
			quickSearchTimer = undefined;

			if (query === page.url.searchParams.toString()) {
				if (revision === quickSearchRevision) {
					isQuickSearchPending = false;
					const currentSearch = page.url.searchParams.get('search') ?? '';
					const currentUser = page.url.searchParams.get('user') ?? '';
					if (searchTerm === currentSearch && userTerm === currentUser) {
						isQuickSearchDirty = false;
					}
				}
				return;
			}

			// eslint-disable-next-line svelte/no-navigation-without-resolve
			void goto(query ? `${logsPath}?${query}` : logsPath, {
				keepFocus: true,
				noScroll: true,
				replaceState: true
			}).then(
				() => {
					if (revision === quickSearchRevision) {
						isQuickSearchPending = false;
						isQuickSearchDirty = false;
					}
				},
				() => {
					if (revision === quickSearchRevision) {
						isQuickSearchPending = false;
					}
				}
			);
		}, 700);
	}

	function trackFilterChanges(event: Event & { currentTarget: HTMLFormElement }) {
		dateError = '';

		const params = readFilterForm(event.currentTarget);
		const hasChanges = advancedFilterKeys.some(
			(name) => params.get(name) !== (filters[name] ?? null)
		);

		unappliedFormKey = hasChanges ? formKey : '';
	}

	function applyFilters(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
		event.preventDefault();
		dateError = '';

		const formParams = readFilterForm(event.currentTarget);
		const from = formParams.get('from');
		const to = formParams.get('to');

		if (from && to && from > to) {
			dateError = 'A data final deve ser igual ou posterior à data inicial.';
			return;
		}

		quickSearchRevision += 1;
		if (quickSearchTimer !== undefined) clearTimeout(quickSearchTimer);
		quickSearchTimer = undefined;
		isQuickSearchPending = false;
		isQuickSearchDirty = true;

		const params = new SvelteURLSearchParams(page.url.searchParams);

		for (const [name, value] of [
			['search', searchTerm.trim()],
			['user', userTerm.trim()]
		] as const) {
			if (value) params.set(name, value);
			else params.delete(name);
		}

		for (const name of advancedFilterKeys) {
			const value = formParams.get(name);
			if (value) params.set(name, value);
			else params.delete(name);
		}

		params.delete('page');

		if (params.get('order') === 'desc') params.delete('order');

		const query = params.toString();
		unappliedFormKey = '';
		isFilterPanelOpen = false;

		const revision = quickSearchRevision;
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		void goto(query ? `${logsPath}?${query}` : logsPath, { noScroll: true }).then(
			() => {
				if (revision === quickSearchRevision) isQuickSearchDirty = false;
			},
			() => {
				if (revision === quickSearchRevision) isQuickSearchPending = false;
			}
		);
	}

	function cancelFilters() {
		dateError = '';
		filterReset += 1;
		unappliedFormKey = '';
		isFilterPanelOpen = false;
	}

	function toggleFilterPanel() {
		if (isFilterPanelOpen) {
			cancelFilters();
			return;
		}

		isFilterPanelOpen = true;
	}

	function clearFilters() {
		quickSearchRevision += 1;
		if (quickSearchTimer !== undefined) clearTimeout(quickSearchTimer);
		quickSearchTimer = undefined;
		isQuickSearchPending = false;
		isQuickSearchDirty = true;

		searchTerm = '';
		userTerm = '';
		dateError = '';
		filterReset += 1;
		unappliedFormKey = '';
		isFilterPanelOpen = false;

		const revision = quickSearchRevision;
		void goto(logsPath, { noScroll: true }).then(
			() => {
				if (revision === quickSearchRevision) isQuickSearchDirty = false;
			},
			() => {
				if (revision === quickSearchRevision) isQuickSearchPending = false;
			}
		);
	}
</script>

<svelte:head>
	<title>Histórico de Logs | {data.portalConfig.platformName}</title>
</svelte:head>

<main class="content-container logs-page">
	<header class="page-header">
		<div class="page-heading">
			<h1>Histórico de Logs</h1>

			<p class="page-subtitle">
				Acompanhe os eventos administrativos registrados em {data.portalConfig.platformName}.
			</p>
		</div>

		{#if canExport}
			<Button variant="outline" disabled={total === 0} onclick={() => (isExportDialogOpen = true)}>
				<Icon iconName="download" />
				Exportar Excel
			</Button>
		{/if}
	</header>

	<section class="logs-card">
		<div class="toolbar">
			<div class="quick-search-fields">
				<label>
					Buscar nos logs
					<input
						type="search"
						name="search"
						value={searchTerm}
						maxlength="200"
						placeholder="Nome, código ou descrição"
						oninput={(event) => {
							searchTerm = event.currentTarget.value;
							scheduleQuickSearch();
						}}
					/>
				</label>

				<label>
					Usuário
					<input
						type="search"
						name="user"
						value={userTerm}
						maxlength="200"
						placeholder="Nome do usuário"
						oninput={(event) => {
							userTerm = event.currentTarget.value;
							scheduleQuickSearch();
						}}
					/>
				</label>
			</div>

			<div class="toolbar-actions">
				<Button
					variant="outline"
					aria-expanded={isFilterPanelOpen}
					aria-controls="advanced-filters"
					onclick={toggleFilterPanel}
				>
					Filtros
				</Button>
			</div>

			{#if isQuickSearchPending}
				<p class="search-hint" role="status">Pesquisando em instantes...</p>
			{/if}
		</div>

		{#key formKey}
			<form
				id="advanced-filters"
				class="toolbar filter-panel"
				onsubmit={applyFilters}
				oninput={trackFilterChanges}
				hidden={!isFilterPanelOpen}
			>
				<div class="filter-fields">
					<label>
						Data inicial
						<input type="date" name="from" value={filters.from ?? ''} />
					</label>

					<label>
						Data final
						<input type="date" name="to" value={filters.to ?? ''} />
					</label>

					<label>
						Tipo de ação
						<select name="actionType" value={filters.actionType ?? ''}>
							<option value="">Todas as ações</option>
							{#if filters.actionType && !AUDIT_ACTION_OPTIONS.some(({ value }) => value === filters.actionType)}
								<option value={filters.actionType}>{getActionLabel(filters.actionType)}</option>
							{/if}
							{#each AUDIT_ACTION_OPTIONS as option (option.value)}
								<option value={option.value}>{option.label}</option>
							{/each}
						</select>
					</label>

					<label>
						Tipo de log
						<select name="entityType" value={filters.entityType ?? ''}>
							<option value="">Todos os tipos</option>
							{#each AUDIT_ENTITY_OPTIONS as option (option.value)}
								<option value={option.value}>{option.label}</option>
							{/each}
						</select>
					</label>

					<label>
						Ordenar por data
						<select name="order" value={filters.order}>
							<option value="desc">Mais recentes primeiro</option>
							<option value="asc">Mais antigos primeiro</option>
						</select>
					</label>
				</div>

				{#if dateError}
					<p class="filter-error" role="alert">{dateError}</p>
				{/if}

				<div class="filter-actions">
					<Button type="submit" disabled={isFetching}>Aplicar</Button>
					<Button type="button" variant="outline" onclick={cancelFilters}>Cancelar</Button>
					<Button type="button" variant="outline" onclick={clearFilters}>Limpar filtros</Button>
				</div>

				{#if hasUnappliedFilters}
					<p class="export-hint" role="status">
						Aplique os filtros para atualizar os resultados e exportar.
					</p>
				{/if}
			</form>
		{/key}

		<div class={['panel', { refreshing: isFetching }]} aria-busy={isFetching}>
			{#if !result.ok && logs.length === 0}
				<div class="state-card error" role="alert">
					<p>{loadError}</p>

					{#if !result.error.status || result.error.status >= 500}
						<Button variant="outline" onclick={() => void invalidateAll()}>Tentar novamente</Button>
					{/if}
				</div>
			{:else if logs.length === 0}
				<NotFoundState
					title="Nenhum log encontrado"
					message="Não há eventos de auditoria para os critérios aplicados."
					hint="Altere a busca ou limpe os filtros para consultar outros eventos."
				/>
			{:else}
				<LogsTable {logs} onselect={(auditId) => (selectedAuditId = auditId)} />

				<div class="table-footer">
					<p class="count">
						Exibindo
						{startItem}-{endItem}
						de {total}
						log{total === 1 ? '' : 's'}
					</p>

					<Pagination {currentPage} {totalPages} onpagechange={goToPage} />
				</div>
			{/if}
		</div>
	</section>
</main>

{#if selectedAuditId !== null}
	<LogDetailModal auditId={selectedAuditId} onclose={() => (selectedAuditId = null)} />
{/if}

{#if isExportDialogOpen && data.user}
	<ExportDialog
		resource="audit_logs"
		{canViewSensitiveFields}
		filterFields={exportFilterFields}
		initialFilters={{ entityType: filters.entityType ?? 'all', actorId: 'all' }}
		onExport={(selection) =>
			exportAuditLogsXlsx({
				entityType: selection.filters.entityType,
				actorId: selection.filters.actorId ? Number(selection.filters.actorId) : undefined,
				fields: selection.fields,
				presetId: selection.presetId
			})}
		onclose={() => (isExportDialogOpen = false)}
	/>
{/if}

<style>
	.logs-page {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-lg);
	}

	.page-header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--spacing-sm);
	}

	.page-heading {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
	}

	.page-header h1 {
		margin: 0;
		font: var(--h1);
		color: var(--heading-color);
	}

	.page-subtitle {
		margin: 0;
		font: var(--paragrafo);
		color: var(--black);
	}

	.logs-card {
		width: 100%;

		display: flex;
		flex-direction: column;

		background-color: var(--white);

		border: var(--border-default);

		border-radius: var(--radius-md);

		box-shadow: var(--regular-shadow);

		overflow: hidden;
	}

	.logs-card :global(.table-wrapper) {
		width: 100%;
		max-width: 100%;

		border: none;
		border-radius: 0;
		box-shadow: none;
	}

	.toolbar {
		display: grid;
		gap: var(--spacing-md);
		padding: var(--spacing-md);
		background-color: var(--background-color);
	}

	.filter-fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 190px), 1fr));
		gap: var(--spacing-sm);
	}

	.filter-fields label {
		display: grid;
		gap: var(--spacing-xs);
		min-width: 0;
		font: var(--label);
	}

	.filter-fields input,
	.filter-fields select {
		width: 100%;
		min-height: 40px;
		padding: var(--spacing-xs) var(--spacing-sm);
		border: var(--border-default);
		border-radius: var(--radius-sm);
		background-color: var(--white);
		color: var(--text-color-primary);
		font: var(--paragrafo);
	}

	.filter-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--spacing-sm);
	}

	.export-hint {
		margin: 0;
		font: var(--label);
	}

	.filter-error {
		margin: 0;
		color: var(--status-red);
	}

	.panel {
		width: 100%;

		display: flex;
		flex-direction: column;

		min-height: 0;

		transition: opacity 0.15s ease;
	}

	.panel.refreshing {
		opacity: 0.55;

		pointer-events: none;
	}

	.state-card {
		width: 100%;

		min-height: 250px;

		display: flex;
		flex-direction: column;

		align-items: center;
		justify-content: center;

		gap: var(--spacing-md);

		padding: var(--spacing-xl);

		text-align: center;
	}

	.state-card p {
		margin: 0;

		color: var(--gray);
	}

	.state-card.error p {
		color: var(--status-red);
	}

	.table-footer {
		width: 100%;

		min-height: 62px;

		display: flex;
		align-items: center;
		justify-content: space-between;

		gap: var(--spacing-md);

		padding: var(--spacing-sm) var(--spacing-md);

		background-color: var(--white);

		border-top: var(--border-default);

		flex-shrink: 0;
	}

	.count {
		margin: 0;

		font: var(--label);

		font-size: 11px;

		color: var(--gray);

		white-space: nowrap;
	}

	@media (max-width: 800px) {
		.page-header {
			flex-direction: column;
		}

		.page-header :global(button) {
			width: 100%;
		}

		.toolbar {
			flex-direction: column;

			align-items: stretch;
		}

		.table-footer {
			flex-direction: column;

			align-items: flex-start;
		}
	}

	.quick-search-fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
		gap: var(--spacing-sm);
	}

	.quick-search-fields label {
		display: grid;
		gap: var(--spacing-xs);
		min-width: 0;
		font: var(--label);
	}

	.quick-search-fields input {
		width: 100%;
		min-height: 40px;
		padding: var(--spacing-xs) var(--spacing-sm);
		border: var(--border-default);
		border-radius: var(--radius-sm);
		background-color: var(--white);
		color: var(--text-color-primary);
		font: var(--paragrafo);
	}

	.toolbar-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--spacing-sm);
	}

	.filter-panel {
		border-top: var(--border-default);
	}

	.filter-panel[hidden] {
		display: none;
	}

	.search-hint {
		margin: 0;
		font: var(--label);
		color: var(--gray);
	}
</style>
