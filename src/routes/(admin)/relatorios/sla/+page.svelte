<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { navigating, page } from '$app/state';
	import Button from '$lib/components/Button.svelte';
	import DashboardPanel from '$lib/components/dashboard/DashboardPanel.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { has } from '$lib/services/access.service';
	import { getSlaStageLabel } from '$lib/constants/sla-report';
	import { exportSlaReport } from '$lib/services/sla-report.service';
	import type { SlaReportFileFormat, SlaReportRowRef } from '$lib/types/sla-report';
	import { triggerBlobDownload } from '$lib/utils/download-file';
	import AccumulationTable from './components/AccumulationTable.svelte';
	import ActiveFilters from './components/ActiveFilters.svelte';
	import ExportDialog from './components/ExportDialog.svelte';
	import NonStageStatusTable from './components/NonStageStatusTable.svelte';
	import PopulationSummary from './components/PopulationSummary.svelte';
	import RequestListModal from './components/RequestListModal.svelte';
	import SlaReportFilters from './components/SlaReportFilters.svelte';
	import StageTimeTable from './components/StageTimeTable.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Navegação pendente para a própria rota (troca de filtros): estado de carregamento.
	const isFetching = $derived(navigating.to?.route?.id === page.route.id);
	const report = $derived(data.result.ok ? data.result.data : null);

	const REPORT_PATH = resolve('/(admin)/relatorios/sla');

	const errorStatus = $derived(data.result.ok ? null : data.result.error.status);
	// Filtro inválido: o contrato prevê 422; o dashboard usa 400 — os dois valem.
	const isInvalidFilter = $derived(errorStatus === 400 || errorStatus === 422);
	// 403 e filtro inválido não têm "Tentar novamente": repetir não muda a
	// permissão nem os filtros. No filtro inválido o caminho é corrigir ou limpar.
	const canRetry = $derived(errorStatus !== null && errorStatus !== 403 && !isInvalidFilter);

	// O detalhe da solicitação fica sob a fila (`queue:read`).
	const canOpenRequest = $derived(has('queue:read', page.data.user));

	// Vazio de verdade: nada criado no período e nada em andamento agora.
	const isEmpty = $derived(
		report !== null &&
			report.population.requestCount === 0 &&
			[...report.stages, ...report.nonStageStatuses].every((row) => row.current.count === 0)
	);

	// Linha com a lista completa aberta no modal.
	let openedRow = $state.raw<{ ref: SlaReportRowRef; label: string } | null>(null);

	// Janela de exportação: o formato é escolhido nela.
	let isExportOpen = $state(false);
	let isExporting = $state(false);
	let exportError = $state<string | null>(null);
	const canExport = $derived(report !== null && !isEmpty && !isFetching);

	function openExport(): void {
		exportError = null;
		isExportOpen = true;
	}

	function closeExport(): void {
		if (!isExporting) isExportOpen = false;
	}

	// Exporta com os filtros aplicados (os da URL), não com o que está
	// digitado no formulário e ainda não foi aplicado.
	async function handleExport(format: SlaReportFileFormat): Promise<void> {
		if (isExporting || !canExport) return;

		isExporting = true;
		exportError = null;
		const result = await exportSlaReport(data.filters, format);
		isExporting = false;

		if (!result.ok) {
			exportError = result.error.message;
			return;
		}

		triggerBlobDownload(result.data.blob, result.data.filename);
		isExportOpen = false;
	}
</script>

<svelte:head>
	<title>Relatório de SLA e gargalos - MAAT</title>
</svelte:head>

<div class="content-container sla-report-page">
	<header class="page-header">
		<div class="page-heading">
			<p class="eyebrow">Relatórios</p>
			<h1>Relatório de SLA e gargalos</h1>
			<p>Veja quanto tempo as solicitações passam em cada etapa e onde elas se acumulam.</p>
		</div>

		<div class="export-action">
			<Button variant="outline" disabled={!canExport} onclick={openExport}>
				<Icon iconName="download" />
				Exportar
			</Button>
		</div>
	</header>

	<SlaReportFilters filters={data.filters} options={data.filterOptions} {isFetching} />

	<div class="report-results" class:is-loading={isFetching} aria-busy={isFetching}>
		{#if !data.result.ok}
			<section class="state-card error" role="alert">
				<h2>
					{isInvalidFilter ? 'Filtros inválidos' : 'Não foi possível carregar o relatório'}
				</h2>
				<p>{data.result.error.message}</p>
				{#if canRetry}
					<Button variant="outline" onclick={() => invalidateAll()}>Tentar novamente</Button>
				{:else if isInvalidFilter}
					<a class="clear-filter" href={REPORT_PATH} data-sveltekit-noscroll>Limpar filtros</a>
				{/if}
			</section>
		{:else if report}
			<ActiveFilters filters={data.filters} options={report.filterOptions} />

			<!-- Também no vazio: mantém o aviso de como o tempo é contado. -->
			<PopulationSummary {report} />

			{#if isEmpty}
				<section class="state-card" aria-live="polite">
					<h2>Nenhuma solicitação encontrada</h2>
					<p>Não há solicitações para os filtros informados. Ajuste ou limpe os filtros.</p>
					<a class="clear-filter" href={REPORT_PATH} data-sveltekit-noscroll>Limpar filtros</a>
				</section>
			{:else}
				<DashboardPanel
					title="Pontos de acúmulo"
					description="Solicitações paradas em cada etapa agora. Não depende do período escolhido."
				>
					<AccumulationTable
						stages={report.stages}
						onShowAll={(stage) =>
							(openedRow = {
								ref: { stageId: stage.stageId, nextStageId: stage.nextStageId },
								label: getSlaStageLabel(stage)
							})}
					/>
				</DashboardPanel>

				<DashboardPanel
					title="Tempo por etapa"
					description="Quanto as solicitações criadas no período levaram para sair de cada etapa. Só conta quem já saiu."
				>
					<StageTimeTable stages={report.stages} />
				</DashboardPanel>

				<DashboardPanel
					title="Pausas, esperas e decisões"
					description="Status fora das etapas: quanto tempo as solicitações passaram neles e quantas estão neles agora."
				>
					<NonStageStatusTable
						statuses={report.nonStageStatuses}
						onShowAll={(status) =>
							(openedRow = { ref: { statusId: status.statusId }, label: status.statusName })}
					/>
				</DashboardPanel>
			{/if}
		{/if}
	</div>
</div>

{#if isExportOpen}
	<ExportDialog
		busy={isExporting}
		error={exportError}
		onclose={closeExport}
		onConfirm={(format) => void handleExport(format)}
	/>
{/if}

{#if openedRow}
	<RequestListModal
		row={openedRow.ref}
		rowLabel={openedRow.label}
		filters={data.filters}
		{canOpenRequest}
		onclose={() => (openedRow = null)}
	/>
{/if}

<style>
	.sla-report-page {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-lg);
		padding-bottom: var(--spacing-xl);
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

	.page-heading h1 {
		color: var(--heading-color);
	}

	.page-heading p:not(.eyebrow) {
		max-width: 640px;
		color: var(--gray);
	}

	.eyebrow {
		font: var(--label);
		color: var(--secondary-color);
		text-transform: uppercase;
		letter-spacing: 0.08em;
	}

	.report-results {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-lg);
		transition: opacity 0.2s ease;
	}

	.report-results.is-loading {
		opacity: 0.6;
	}

	.state-card {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--spacing-md);
		padding: var(--spacing-lg);
		background: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-md);
	}

	.state-card h2 {
		font: var(--h3);
		color: var(--heading-color);
	}

	.clear-filter {
		padding: var(--spacing-sm) 0;
		font: var(--button);
		color: var(--primary-color);
	}

	.clear-filter:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.state-card.error {
		border-color: var(--status-red);
	}

	@media (max-width: 760px) {
		.page-header {
			flex-direction: column;
		}

		.export-action,
		.export-action :global(button) {
			width: 100%;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.report-results {
			transition: none;
		}
	}
</style>
