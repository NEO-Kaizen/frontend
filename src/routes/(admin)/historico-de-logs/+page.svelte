<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import { resolve } from '$app/paths';
	import { SvelteURLSearchParams } from 'svelte/reactivity';

	import Button from '$lib/components/Button.svelte';
	import NotFoundState from '$lib/components/NotFoundState.svelte';
	import Pagination from '$lib/components/tables/Pagination.svelte';
	import {
		AUDIT_ACTION_OPTIONS,
		AUDIT_ENTITY_OPTIONS,
		getActionLabel
	} from '$lib/audit/audit-labels';
	import { exportAuditHistory } from '$lib/services/audit-history.service';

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

	let isExporting = $state(false);
	let exportError = $state('');
	let dateError = $state('');
	let filterReset = $state(0);
	const filters = $derived(data.filters);
	const formKey = $derived(JSON.stringify([filters, filterReset]));
	let unappliedFormKey = $state('');
	const hasUnappliedFilters = $derived(unappliedFormKey === formKey);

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

	function trackFilterChanges(event: Event & { currentTarget: HTMLFormElement }) {
		dateError = '';
		const params = readFilterForm(event.currentTarget);
		const hasChanges = Object.entries(filters).some(
			([name, value]) => params.get(name) !== (value ?? null)
		);
		unappliedFormKey = hasChanges ? formKey : '';
	}

	function applyFilters(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
		event.preventDefault();
		exportError = '';
		dateError = '';
		const params = readFilterForm(event.currentTarget);
		const from = params.get('from');
		const to = params.get('to');

		if (from && to && from > to) {
			dateError = 'A data final deve ser igual ou posterior à data inicial.';
			return;
		}

		if (params.get('order') === 'desc') params.delete('order');
		const query = params.toString();
		unappliedFormKey = '';
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		void goto(query ? `${logsPath}?${query}` : logsPath, { noScroll: true });
	}

	function clearFilters() {
		exportError = '';
		dateError = '';
		filterReset += 1;
		unappliedFormKey = '';
		void goto(logsPath, { noScroll: true });
	}

	async function downloadWorkbook() {
		isExporting = true;
		exportError = '';
		try {
			const download = await exportAuditHistory(filters);
			if (!download.ok) {
				exportError = download.error.message;
				return;
			}
			const objectUrl = URL.createObjectURL(download.data);
			const link = document.createElement('a');
			link.href = objectUrl;
			link.download = 'historico-de-logs.xlsx';
			document.body.append(link);
			link.click();
			link.remove();
			setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
		} finally {
			isExporting = false;
		}
	}
</script>

<svelte:head>
	<title>Histórico de Logs | {data.portalConfig.platformName}</title>
</svelte:head>

<main class="content-container logs-page">
	<header class="page-header">
		<h1>Histórico de Logs</h1>

		<p class="page-subtitle">
			Acompanhe os eventos administrativos registrados em {data.portalConfig.platformName}.
		</p>
	</header>

	<section class="logs-card">
		{#key formKey}
			<form class="toolbar" onsubmit={applyFilters} oninput={trackFilterChanges}>
				<div class="filter-fields">
					<label>
						Buscar nos logs
						<input
							type="search"
							name="search"
							value={filters.search ?? ''}
							maxlength="200"
							placeholder="Nome, código ou descrição"
						/>
					</label>
					<label>
						Usuário
						<input
							name="user"
							value={filters.user ?? ''}
							maxlength="200"
							placeholder="Nome do usuário"
						/>
					</label>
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
					<Button type="submit" disabled={isFetching}>Aplicar filtros</Button>
					<Button variant="outline" onclick={clearFilters}>Limpar filtros</Button>
					<Button
						variant="outline"
						loading={isExporting}
						disabled={isFetching || hasUnappliedFilters || !result.ok || !data.canExport}
						onclick={() => void downloadWorkbook()}>Exportar Excel</Button
					>
				</div>
				{#if hasUnappliedFilters}
					<p class="export-hint" role="status">Aplique os filtros para exportar os resultados.</p>
				{/if}
				{#if exportError}<p class="export-error" role="alert">{exportError}</p>{/if}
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

<style>
	.logs-page {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-lg);
	}

	.page-header {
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

	.export-error,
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
		.table-footer {
			flex-direction: column;

			align-items: flex-start;
		}
	}
</style>
