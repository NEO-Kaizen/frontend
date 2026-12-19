<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import { resolve } from '$app/paths';
	import { SvelteMap, SvelteURLSearchParams } from 'svelte/reactivity';

	import Button from '$lib/components/Button.svelte';
	import ExportDialog from '$lib/components/ExportDialog.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import {
		AUDIT_ACTION_OPTIONS,
		AUDIT_ENTITY_OPTIONS,
		getActionLabel
	} from '$lib/audit/audit-labels';
	import { exportAuditLogsXlsx } from '$lib/services/audit-history.service';
	import { has } from '$lib/services/access.service';
	import { notifyError } from '$lib/utils/feedback';
	import { canViewSensitiveExportFields } from '$lib/utils/permission-checks';

	import LogDetailModal from './components/LogDetailModal.svelte';
	import LogFilters from './components/LogFilters.svelte';
	import LogsTable from './components/LogsTable.svelte';
	import type { LogFiltersState } from '$lib/types/audit';
	import type { ExportFilterField, ExportFilterOption } from '$lib/types/export';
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
	const canRetry = $derived(!result.ok && (!result.error.status || result.error.status >= 500));

	const filters = $derived(data.filters);
	const activeSearch = $derived(filters.search ?? '');

	const canExport = $derived(has('audit:read', data.user));
	const canViewSensitiveFields = $derived(canViewSensitiveExportFields(data.user));

	let isExportDialogOpen = $state(false);

	const entityOptions: ExportFilterOption[] = [
		{ value: 'all', label: 'Todos os tipos' },
		...AUDIT_ENTITY_OPTIONS.map((option) => ({ value: option.value, label: option.label }))
	];

	// Inclui a ação atual mesmo que desconhecida (ação futura vinda pela URL),
	// para o select do diálogo não abrir vazio.
	const actionOptions = $derived<ExportFilterOption[]>([
		{ value: 'all', label: 'Todas as ações' },
		...(filters.actionType &&
		!AUDIT_ACTION_OPTIONS.some(({ value }) => value === filters.actionType)
			? [{ value: filters.actionType, label: getActionLabel(filters.actionType) }]
			: []),
		...AUDIT_ACTION_OPTIONS
	]);

	// Atores distintos do recorte atual (vindos do backend); o fallback cobre
	// mocks/respostas antigas sem `actors`.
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
		{ key: 'actorId', label: 'Usuário (ator)', kind: 'select', options: actorOptions },
		{ key: 'actionType', label: 'Tipo de ação', kind: 'select', options: actionOptions },
		{ key: 'from', label: 'Data inicial', kind: 'date' },
		{ key: 'to', label: 'Data final', kind: 'date' },
		{ key: 'user', label: 'Nome do usuário', kind: 'text', maxlength: 200 },
		{ key: 'search', label: 'Busca', kind: 'text', maxlength: 200 }
	]);

	// O diálogo já abre com os filtros aplicados na tela.
	const exportInitialFilters = $derived<Record<string, string>>({
		entityType: filters.entityType ?? 'all',
		actorId: 'all',
		actionType: filters.actionType ?? 'all',
		from: filters.from ?? '',
		to: filters.to ?? '',
		user: filters.user ?? '',
		search: filters.search ?? ''
	});

	function selectedFilter(value: string | undefined): string | undefined {
		return value && value !== 'all' ? value : undefined;
	}

	let selectedAuditId = $state<number | null>(null);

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

	async function navigate(overrides: Record<string, string | null>, keepFocus = false) {
		const target = `${logsPath}${buildParams(overrides)}`;

		try {
			// Plugin não aceita query string após resolve() (eslint-plugin-svelte#1327);
			// a navegação é validada em runtime pelo SvelteKit.
			// eslint-disable-next-line svelte/no-navigation-without-resolve
			await goto(target, { keepFocus, noScroll: true });
		} catch {
			notifyError('Não foi possível atualizar os logs. Tente novamente.');
		}
	}

	function goToPage(nextPage: number) {
		void navigate({ page: nextPage > 1 ? String(nextPage) : null }, true);
	}

	function handleSearch(term: string) {
		void navigate({ page: null, search: term || null }, true);
	}

	function handleFilterChange(next: LogFiltersState) {
		void navigate({
			page: null,
			user: next.user ?? null,
			from: next.from ?? null,
			to: next.to ?? null,
			actionType: next.actionType ?? null,
			entityType: next.entityType ?? null,
			// `desc` é o padrão: não polui a URL.
			order: next.order === 'asc' ? 'asc' : null
		});
	}

	function handleClear() {
		void goto(logsPath, { noScroll: true });
	}
</script>

<svelte:head>
	<title>Histórico de Logs | {data.portalConfig.platformName}</title>
</svelte:head>

<main class="content-container logs-page">
	<header class="logs-page__header">
		<div>
			<h1>Histórico de Logs</h1>
			<p>Acompanhe os eventos administrativos registrados em {data.portalConfig.platformName}.</p>
		</div>

		{#if canExport}
			<Button
				variant="outline"
				disabled={isFetching || !result.ok || total === 0}
				onclick={() => (isExportDialogOpen = true)}
			>
				<Icon iconName="download" />
				Exportar Excel
			</Button>
		{/if}
	</header>

	<LogFilters
		{filters}
		search={activeSearch}
		isSearching={isFetching}
		onSearch={handleSearch}
		onFilterChange={handleFilterChange}
		onClear={handleClear}
	/>

	<LogsTable
		{logs}
		{total}
		page={currentPage}
		pageSize={limit}
		{totalPages}
		{isFetching}
		errorMessage={loadError}
		{canRetry}
		emptyMessage="Ajuste a busca ou os filtros e tente novamente."
		onselect={(auditId) => (selectedAuditId = auditId)}
		onpagechange={goToPage}
		onretry={() => void invalidateAll()}
	/>
</main>

{#if selectedAuditId !== null}
	<LogDetailModal auditId={selectedAuditId} onclose={() => (selectedAuditId = null)} />
{/if}

{#if isExportDialogOpen && data.user}
	<ExportDialog
		resource="audit_logs"
		{canViewSensitiveFields}
		filterFields={exportFilterFields}
		initialFilters={exportInitialFilters}
		onExport={(selection) =>
			exportAuditLogsXlsx({
				entityType: selectedFilter(selection.filters.entityType),
				actorId:
					selection.filters.actorId && selection.filters.actorId !== 'all'
						? Number(selection.filters.actorId)
						: undefined,
				actionType: selectedFilter(selection.filters.actionType),
				from: selection.filters.from || undefined,
				to: selection.filters.to || undefined,
				user: selection.filters.user?.trim() || undefined,
				search: selection.filters.search?.trim() || undefined,
				order: filters.order,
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
		width: 100%;
		gap: var(--spacing-lg);
	}

	.logs-page__header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--spacing-sm);
	}

	.logs-page__header > div {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
	}

	.logs-page__header h1,
	.logs-page__header p {
		margin: 0;
	}

	@media (max-width: 640px) {
		.logs-page__header {
			flex-direction: column;
		}

		.logs-page__header :global(button) {
			width: 100%;
		}
	}
</style>
