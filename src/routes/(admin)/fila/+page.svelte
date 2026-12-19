<script lang="ts">
	import { afterNavigate, goto, invalidate } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import { resolve } from '$app/paths';
	import { env } from '$env/dynamic/public';
	import { onMount } from 'svelte';
	import { SvelteSet, SvelteURLSearchParams } from 'svelte/reactivity';

	import ExportDialog from '$lib/components/ExportDialog.svelte';
	import QueueRefresh from '$lib/components/QueueRefresh.svelte';
	import {
		acquireSlaQueueClient,
		slaQueueWebSocketUrl,
		type SlaQueueClient,
		type SlaQueueSnapshot
	} from '$lib/services/sla-queue.service';
	import { isInteractionProtected } from '$lib/utils/interaction-protection';
	import { hasSlaMonitoring, monitoringMetrics } from '$lib/utils/queue-monitoring';
	import MetricsSummary from '$lib/components/MetricsSummary.svelte';
	import QueueFilters from '$lib/components/QueueFilters.svelte';
	import SolicitationTable from '$lib/components/tables/SolicitationTable.svelte';
	import RequestRowActions from '$lib/components/RequestRowActions.svelte';
	import Button from '$lib/components/Button.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import QuickViewModal from './components/QuickViewModal.svelte';
	import { exportQueueXlsx } from '$lib/services/report.service';
	import { canExportInternalPdf, canMonitorSlaQueue, has } from '$lib/services/access.service';
	import { exportInternalRequestPdf } from '$lib/services/request-pdf.service';
	import { notifyError } from '$lib/utils/feedback';
	import { canViewSensitiveExportFields } from '$lib/utils/permission-checks';
	import { startDownload } from '$lib/utils/download';
	import {
		ALL_FILTER,
		DEFAULT_SORT_BY,
		DEFAULT_SORT_ORDER,
		MAX_SEARCH_LENGTH,
		parseQueueFilterQuery
	} from '$lib/utils/queue-filters';

	import type { ExportFilterField } from '$lib/types/export';
	import type { MetricItem } from '$lib/types/metrics';
	import type {
		PriorityFilter,
		QueueFiltersState,
		QueueSortField,
		QueueSortOrder
	} from '$lib/types/queue';
	import type { RequestStatus, RequestSummary } from '$lib/types/request';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Navegação pendente para a própria rota: estado de carregamento da tabela.
	// `invalidate` não popula `navigating`; o estado local cobre o retry.
	let isRetrying = $state(false);
	const navigatingQueue = $derived(navigating.to?.route?.id === page.route.id);

	// Transporte do RF01: o snapshot vem do cliente compartilhado e o load
	// continua sendo a fonte dos dados exibidos.
	let slaSnapshot = $state<SlaQueueSnapshot | null>(null);
	let slaClient: SlaQueueClient | undefined;
	const slaApplying = $derived(slaSnapshot?.applying ?? false);
	const slaPendingCount = $derived(slaSnapshot?.pending.solicitacoesDistintas ?? 0);
	const slaLastSyncedAt = $derived(slaSnapshot?.lastSyncedAt ?? null);

	const isFetching = $derived(navigatingQueue || isRetrying || slaApplying);
	let isExportDialogOpen = $state(false);
	let selectedRequest = $state<RequestSummary | null>(null);

	const canExport = $derived(has('queue:export', data.user));
	const canExportPdf = $derived(canExportInternalPdf(data.user));
	const exportingProtocols = new SvelteSet<string>();
	const canViewSensitiveFields = $derived(canViewSensitiveExportFields(data.user));
	const hasExportableRows = $derived(data.result.ok && data.result.data.total > 0);

	// A borda é a custódia existente de `queue:read`; o backend decide o universo.
	const canMonitorSla = $derived(canMonitorSlaQueue(data.user ?? null));
	const slaCapability = $derived(
		data.metricsResult.ok && hasSlaMonitoring(data.metricsResult.data)
	);
	const monitoringCards = $derived(
		slaCapability && data.metricsResult.ok ? monitoringMetrics(data.metricsResult.data) : []
	);

	const queuePath = resolve('/(admin)/fila');

	// Filtros com estado local: o select responde na hora, sem esperar a
	// navegação (a URL só muda após o load resolver). A URL continua sendo a
	// fonte de verdade — `afterNavigate` ressincroniza em voltar/avançar e busca.
	const activeSearch = $derived(parseQueueFilterQuery(page.url.searchParams).search ?? '');

	const initial = parseQueueFilterQuery(page.url.searchParams);

	let status = $state<string>(initial.status ?? ALL_FILTER);
	let priority = $state<string>(initial.priority ?? ALL_FILTER);
	let assigneeId = $state(initial.assigneeId ?? ALL_FILTER);
	let department = $state(initial.department ?? ALL_FILTER);
	let dateFrom = $state(initial.createdFrom ?? '');
	let dateTo = $state(initial.createdTo ?? '');
	let sortBy = $state<QueueSortField>(initial.sortBy ?? DEFAULT_SORT_BY);
	let sortOrder = $state<QueueSortOrder>(initial.sortOrder ?? DEFAULT_SORT_ORDER);
	let monitoring = $state<string>(initial.monitoring ?? ALL_FILTER);

	const showMonitoring = $derived(
		canMonitorSla &&
			(monitoringCards.length > 0 ||
				(data.result.ok && data.monitoring !== ALL_FILTER) ||
				(data.result.ok && data.result.data.data.some((item) => item.monitoring !== undefined)))
	);

	function syncFiltersFromUrl() {
		const current = parseQueueFilterQuery(page.url.searchParams);

		status = current.status ?? ALL_FILTER;
		priority = current.priority ?? ALL_FILTER;
		assigneeId = current.assigneeId ?? ALL_FILTER;
		department = current.department ?? ALL_FILTER;
		dateFrom = current.createdFrom ?? '';
		dateTo = current.createdTo ?? '';
		sortBy = current.sortBy ?? DEFAULT_SORT_BY;
		sortOrder = current.sortOrder ?? DEFAULT_SORT_ORDER;
		monitoring = current.monitoring ?? ALL_FILTER;
	}

	afterNavigate(() => {
		syncFiltersFromUrl();
		// A navegação terminou: se havia pendência protegida, ela pode ser aplicada.
		slaClient?.evaluate();
	});

	const statusOptions = $derived.by(() => [
		{ value: ALL_FILTER, label: 'Todos' },
		...data.portalConfig.statuses
			.filter((item) => item.isActive)
			.map((item) => ({ value: item.name, label: item.name }))
	]);

	const priorityOptions = [
		{ value: ALL_FILTER, label: 'Todas' },
		{ value: 'Baixa', label: 'Baixa' },
		{ value: 'Média', label: 'Média' },
		{ value: 'Alta', label: 'Alta' },
		{ value: 'Crítica', label: 'Crítica' },
		{ value: 'nenhum', label: 'Nenhuma' }
	];

	const sortByOptions = [
		{ value: DEFAULT_SORT_BY, label: 'Data de criação' },
		{ value: 'priority', label: 'Prioridade' },
		{ value: 'status', label: 'Status' },
		{ value: 'protocol', label: 'Protocolo' }
	];

	const sortOrderOptions = [
		{ value: DEFAULT_SORT_ORDER, label: 'Decrescente' },
		{ value: 'asc', label: 'Crescente' }
	];

	// Roster vem do envelope de GET /queue (id + nome), independente dos filtros.
	const assigneeOptions = $derived.by(() => {
		const roster = data.result.ok ? data.result.data.assignees : [];

		return [
			{ value: ALL_FILTER, label: 'Todos' },
			{ value: 'unassigned', label: 'Sem responsável' },
			...roster.map((assignee) => ({
				value: String(assignee.id),
				label: assignee.name
			}))
		];
	});

	// Departamentos também são globais no envelope; o atual entra mesmo fora da lista
	// para não sumir da UI quando o backend ainda não o retorna.
	const departmentOptions = $derived.by(() => {
		const source = data.result.ok ? data.result.data.departments : undefined;
		const list = Array.isArray(source)
			? source.filter((item): item is string => typeof item === 'string')
			: [];
		const unique = Array.from(new Set(list.map((item) => item.trim()).filter(Boolean)))
			.sort((a, b) => a.localeCompare(b, 'pt-BR'))
			.map((value) => ({ value, label: value }));

		if (department !== ALL_FILTER && !unique.some((option) => option.value === department)) {
			unique.push({ value: department, label: department });
			unique.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
		}

		return [{ value: ALL_FILTER, label: 'Todos' }, ...unique];
	});

	const exportFilterFields = $derived<ExportFilterField[]>([
		{
			key: 'search',
			label: 'Busca',
			kind: 'text',
			placeholder: 'Protocolo, processo ou solicitante',
			maxlength: MAX_SEARCH_LENGTH
		},
		{ key: 'status', label: 'Status', kind: 'select', options: statusOptions },
		{ key: 'priority', label: 'Prioridade', kind: 'select', options: priorityOptions },
		{ key: 'assigneeId', label: 'Responsável', kind: 'select', options: assigneeOptions },
		{ key: 'department', label: 'Departamento', kind: 'select', options: departmentOptions },
		{ key: 'createdFrom', label: 'Data inicial', kind: 'date' },
		{ key: 'createdTo', label: 'Data final', kind: 'date' },
		{ key: 'sortBy', label: 'Ordenar por', kind: 'select', options: sortByOptions },
		{ key: 'sortOrder', label: 'Direção', kind: 'select', options: sortOrderOptions }
	]);

	const metrics = $derived.by<MetricItem[]>(() => {
		if (!data.metricsResult.ok) {
			return [];
		}

		return [
			{
				label: 'Volume Total',
				value: data.metricsResult.data.totalRequests,
				iconName: 'queueSummary',
				tone: 'indigo'
			},
			{
				label: 'Sem Responsável',
				value: data.metricsResult.data.unassignedRequests,
				iconName: 'doNotDisturb',
				tone: 'neutral'
			},
			{
				label: 'Em Andamento',
				value: data.metricsResult.data.inProgressRequests,
				iconName: 'pending',
				tone: 'orange'
			},
			{
				label: 'Atrasadas',
				value: data.metricsResult.data.overdueRequests ?? 'Indisponível',
				iconName: 'priority',
				tone: 'danger'
			}
		];
	});

	function buildQueueParams(overrides: Record<string, string | null>): string {
		const searchParams = new SvelteURLSearchParams(page.url.searchParams);

		for (const [key, value] of Object.entries(overrides)) {
			if (value === null || value === ALL_FILTER) {
				searchParams.delete(key);
			} else {
				searchParams.set(key, value);
			}
		}

		const query = searchParams.toString();

		return query ? `?${query}` : '';
	}

	function hasBlockingInteraction(): boolean {
		return (
			document.querySelector(
				'[role="dialog"][aria-modal="true"], [role="alertdialog"], [aria-expanded="true"], details[open]'
			) !== null
		);
	}

	function canApplySlaUpdate(): boolean {
		return !isInteractionProtected({
			activeElement: document.activeElement,
			hasBlockingInteraction: hasBlockingInteraction(),
			isNavigating: navigatingQueue
		});
	}

	// Relê a lista e as métricas pelo load atual, preservando URL, filtros,
	// página e ordenação. Só devolve `true` quando a lista efetivamente recarregou.
	async function refreshQueueData(): Promise<boolean> {
		try {
			await Promise.all([invalidate('app:queue'), invalidate('app:queue-metrics')]);
		} catch {
			return false;
		}

		const result = (page.data as { result?: { ok: boolean } }).result;
		return result?.ok === true;
	}

	async function fallbackRefresh(): Promise<void> {
		if (isRetrying) return;

		isRetrying = true;
		try {
			await refreshQueueData();
		} finally {
			isRetrying = false;
		}
	}

	function handleQueueRefresh(): void {
		if (slaClient) {
			slaClient.requestRefresh();
			return;
		}

		void fallbackRefresh();
	}

	onMount(() => {
		const apiUrl = env.PUBLIC_API_URL;
		if (!apiUrl || !canMonitorSla) return;

		const session = acquireSlaQueueClient({
			url: slaQueueWebSocketUrl(apiUrl),
			apply: refreshQueueData,
			canApply: canApplySlaUpdate,
			onSnapshot: (snapshot) => {
				slaSnapshot = snapshot;
			}
		});
		slaClient = session.client;

		let focusOutTimer: ReturnType<typeof setTimeout> | undefined;
		const handleFocusOut = () => {
			if (focusOutTimer) clearTimeout(focusOutTimer);
			focusOutTimer = setTimeout(() => slaClient?.evaluate(), 0);
		};
		const handleFocusIn = () => slaClient?.evaluate();
		const handleVisibility = () => {
			if (document.visibilityState === 'visible') slaClient?.wake();
		};
		const handleOnline = () => slaClient?.wake();

		document.addEventListener('focusin', handleFocusIn);
		document.addEventListener('focusout', handleFocusOut);
		document.addEventListener('visibilitychange', handleVisibility);
		window.addEventListener('online', handleOnline);

		return () => {
			if (focusOutTimer) clearTimeout(focusOutTimer);
			document.removeEventListener('focusin', handleFocusIn);
			document.removeEventListener('focusout', handleFocusOut);
			document.removeEventListener('visibilitychange', handleVisibility);
			window.removeEventListener('online', handleOnline);
			session.release();
			slaClient = undefined;
		};
	});

	function goToPage(nextPage: number) {
		const target = `${queuePath}${buildQueueParams({
			page: nextPage > 1 ? String(nextPage) : null
		})}`;

		// Plugin não aceita query string após resolve() (eslint-plugin-svelte#1327);
		// a navegação é validada em runtime pelo SvelteKit.
		// Sem invalidateAll: o load da lista já reroda ao mudar ?page; forçá-lo
		// refaria também o load das métricas.
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		void goto(target, {
			keepFocus: true,
			noScroll: true,
			replaceState: true
		}).catch(() => notifyError('Não foi possível carregar a página. Tente novamente.'));
	}

	async function handleFilterChange(next: QueueFiltersState) {
		status = next.status;
		priority = next.priority;
		assigneeId = next.assignee;
		department = next.department;
		dateFrom = next.dateFrom;
		dateTo = next.dateTo;
		sortBy = next.sortBy;
		sortOrder = next.sortOrder;
		monitoring = next.monitoring ?? ALL_FILTER;

		const target = `${queuePath}${buildQueueParams({
			page: null,
			status: next.status,
			priority: next.priority,
			assigneeId: next.assignee ?? ALL_FILTER,
			monitoring: next.monitoring ?? ALL_FILTER,
			department: next.department,
			createdFrom: next.dateFrom || null,
			createdTo: next.dateTo || null,
			sortBy: next.sortBy === DEFAULT_SORT_BY ? null : next.sortBy,
			sortOrder: next.sortOrder === DEFAULT_SORT_ORDER ? null : next.sortOrder
		})}`;

		try {
			// eslint-disable-next-line svelte/no-navigation-without-resolve
			await goto(target, { keepFocus: true, noScroll: true });
		} catch {
			syncFiltersFromUrl();
			notifyError('Não foi possível aplicar os filtros. Tente novamente.');
		}
	}

	async function handleClearFilters(): Promise<void> {
		status = ALL_FILTER;
		priority = ALL_FILTER;
		assigneeId = ALL_FILTER;
		department = ALL_FILTER;
		dateFrom = '';
		dateTo = '';
		sortBy = DEFAULT_SORT_BY;
		sortOrder = DEFAULT_SORT_ORDER;
		monitoring = ALL_FILTER;

		try {
			await goto(queuePath, { keepFocus: true, noScroll: true });
		} catch {
			syncFiltersFromUrl();
			notifyError('Não foi possível limpar os filtros. Tente novamente.');
		}
	}

	async function handleSearch(term: string): Promise<void> {
		const target = `${queuePath}${buildQueueParams({
			page: null,
			search: term ? term.trim() : null
		})}`;

		try {
			// eslint-disable-next-line svelte/no-navigation-without-resolve
			await goto(target, { keepFocus: true, noScroll: true });
		} catch {
			notifyError('Não foi possível aplicar a busca. Tente novamente.');
		}
	}

	async function retryQueue() {
		if (isRetrying) return;

		isRetrying = true;

		try {
			await invalidate('app:queue');
		} catch {
			notifyError('Não foi possível recarregar a fila. Tente novamente.');
		} finally {
			isRetrying = false;
		}
	}

	function openQuickView(request: RequestSummary) {
		selectedRequest = request;
	}

	async function handleExportPdf(protocol: string): Promise<void> {
		if (!canExportPdf || isFetching || exportingProtocols.has(protocol)) return;

		exportingProtocols.add(protocol);

		try {
			const result = await exportInternalRequestPdf(protocol);

			if (!result.ok) {
				notifyError(result.error.message);
				return;
			}

			startDownload(result.data.blob, result.data.filename);
		} finally {
			exportingProtocols.delete(protocol);
		}
	}
</script>

<svelte:head>
	<title>Fila Centralizada | {data.portalConfig.platformName}</title>
</svelte:head>

<main class="content-container queue-page">
	<header class="queue-page__header">
		<div>
			<h1>Fila Centralizada</h1>
			<p>Gestão e acompanhamento operacional de demandas</p>
		</div>

		<QueueRefresh
			busy={navigatingQueue || isRetrying}
			pendingCount={canMonitorSla ? slaPendingCount : 0}
			isApplying={canMonitorSla && slaApplying}
			isProtected={canMonitorSla && (slaSnapshot?.isProtected ?? false)}
			lastSyncedAt={canMonitorSla ? slaLastSyncedAt : null}
			error={canMonitorSla ? (slaSnapshot?.error ?? null) : null}
			onrefresh={handleQueueRefresh}
		/>

		{#if canExport}
			<Button
				variant="outline"
				disabled={!hasExportableRows}
				onclick={() => (isExportDialogOpen = true)}
			>
				<Icon iconName="download" />
				Exportar Excel
			</Button>
		{/if}
	</header>

	{#if data.metricsResult.ok}
		<MetricsSummary {metrics} />
		{#if canMonitorSla && monitoringCards.length > 0}
			<section class="queue-monitoring" aria-labelledby="queue-monitoring-title">
				<h2 id="queue-monitoring-title">Monitoramento de SLA</h2>
				<MetricsSummary metrics={monitoringCards} />
			</section>
		{/if}
	{:else}
		<div class="metrics-state metrics-state--error" role="alert">
			<p>{data.metricsResult.error.message}</p>

			<Button
				variant="outline"
				loading={isFetching}
				onclick={() => void invalidate('app:queue-metrics')}
			>
				Tentar novamente
			</Button>
		</div>
	{/if}

	<QueueFilters
		{status}
		{priority}
		assignee={assigneeId}
		{monitoring}
		{showMonitoring}
		{department}
		{dateFrom}
		{dateTo}
		{sortBy}
		{sortOrder}
		{statusOptions}
		{priorityOptions}
		{assigneeOptions}
		{departmentOptions}
		{sortByOptions}
		{sortOrderOptions}
		search={activeSearch}
		isSearching={isFetching}
		onFilterChange={(next) => void handleFilterChange(next)}
		onSearch={(term) => void handleSearch(term)}
		onClear={() => void handleClearFilters()}
	/>

	<SolicitationTable
		page={data.page}
		result={data.result}
		{isFetching}
		showMonitoring={canMonitorSla}
		{canExportPdf}
		{exportingProtocols}
		onExportPdf={handleExportPdf}
		detailRoute="/(admin)/fila/[protocolo]"
		emptyMessage="Ajuste a busca ou os filtros e tente novamente."
		onretry={() => void retryQueue()}
		onpagechange={goToPage}
		onselect={openQuickView}
	>
		{#snippet rowActions(request: RequestSummary)}
			<RequestRowActions protocol={request.protocol} />
		{/snippet}
	</SolicitationTable>
</main>

{#if isExportDialogOpen && data.user}
	<ExportDialog
		resource="queue"
		{canViewSensitiveFields}
		filterFields={exportFilterFields}
		initialFilters={{
			search: activeSearch,
			status,
			priority,
			assigneeId,
			department,
			createdFrom: dateFrom,
			createdTo: dateTo,
			sortBy,
			sortOrder
		}}
		onExport={(selection) => {
			let createdFrom = selection.filters.createdFrom;
			let createdTo = selection.filters.createdTo;
			if (createdFrom && createdTo && createdFrom > createdTo) {
				[createdFrom, createdTo] = [createdTo, createdFrom];
			}

			return exportQueueXlsx({
				search: selection.filters.search,
				status: selection.filters.status as RequestStatus | undefined,
				priority: selection.filters.priority as PriorityFilter | undefined,
				assigneeId: selection.filters.assigneeId,
				department: selection.filters.department,
				createdFrom,
				createdTo,
				sortBy: selection.filters.sortBy as QueueSortField | undefined,
				sortOrder: selection.filters.sortOrder as QueueSortOrder | undefined,
				fields: selection.fields,
				presetId: selection.presetId
			});
		}}
		onclose={() => (isExportDialogOpen = false)}
	/>
{/if}

{#if selectedRequest}
	<QuickViewModal request={selectedRequest} onclose={() => (selectedRequest = null)} />
{/if}

<style>
	.queue-page {
		display: flex;
		flex-direction: column;
		width: 100%;
		gap: var(--spacing-lg);
	}

	.queue-monitoring {
		margin-top: var(--spacing-md);
	}

	.queue-monitoring h2 {
		margin: 0 0 var(--spacing-sm);
		font: var(--label);
		text-transform: uppercase;
		color: var(--text-color-secondary);
	}

	.queue-page__header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--spacing-sm);
	}

	.queue-page__header > div {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
	}

	.queue-page__header h1,
	.queue-page__header p {
		margin: 0;
	}

	.metrics-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--spacing-sm);
		margin: 0;
		padding: var(--spacing-lg);
		text-align: center;
		font: var(--paragrafo);
		color: var(--gray);
		background: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-md);
		box-shadow: var(--regular-shadow);
	}

	.metrics-state p {
		margin: 0;
	}

	.metrics-state--error {
		color: var(--status-red);
	}

	@media (max-width: 640px) {
		.queue-monitoring {
			margin-top: var(--spacing-md);
		}

		.queue-monitoring h2 {
			margin: 0 0 var(--spacing-sm);
			font: var(--label);
			text-transform: uppercase;
			color: var(--text-color-secondary);
		}

		.queue-page__header {
			flex-direction: column;
		}

		.queue-page__header :global(button) {
			width: 100%;
		}
	}
</style>
