<script lang="ts">
	import DashboardChart from '$lib/components/dashboard/DashboardChart.svelte';
	import DashboardEmptyState from '$lib/components/dashboard/DashboardEmptyState.svelte';
	import DashboardPanel from '$lib/components/dashboard/DashboardPanel.svelte';
	import DashboardSection from '$lib/components/dashboard/DashboardSection.svelte';
	import DashboardSeriesChart from '$lib/components/dashboard/DashboardSeriesChart.svelte';
	import type {
		DashboardGranularity,
		DashboardPriorityMetric,
		DashboardStatusTone,
		DashboardStrategicMetrics
	} from '$lib/types/dashboard';
	import type { ThemeTokens } from '$lib/types/portal-config';
	import { formatGranularityLabel, formatPeriodLabel } from '$lib/utils/dashboard-format';

	// Análise estratégica: gráficos de tendência e concentração da demanda.
	// Cada painel exibe o próprio estado vazio quando não há dados no período.
	interface Props {
		strategic: DashboardStrategicMetrics;
		granularity: DashboardGranularity;
		palette: ThemeTokens;
	}

	let { strategic, granularity, palette }: Props = $props();

	const PRIORITY_ORDER: Record<DashboardPriorityMetric['label'], number> = {
		Crítica: 0,
		Alta: 1,
		Média: 2,
		Baixa: 3,
		'Não priorizada': 4
	};

	const statusColors = $derived<Record<DashboardStatusTone, string>>({
		error: palette.statuses.error.color,
		success: palette.statuses.success.color,
		info: palette.statuses.info.color,
		warning: palette.statuses.warning.color,
		neutral: palette.statuses.neutral.color
	});

	const priorityColors = $derived<Record<DashboardPriorityMetric['label'], string>>({
		Crítica: statusColors.error,
		Alta: statusColors.warning,
		Média: statusColors.info,
		Baixa: statusColors.success,
		'Não priorizada': statusColors.neutral
	});

	const flow = $derived(strategic.inflowVsCompletion);
	const hasFlow = $derived(flow.some((point) => point.created > 0 || point.completed > 0));

	const prioritiesBySeverity = $derived(
		[...strategic.priorityCreated].sort(
			(left, right) => PRIORITY_ORDER[left.label] - PRIORITY_ORDER[right.label]
		)
	);

	const pareto = $derived(strategic.categoryPareto);
</script>

<DashboardSection
	title="Análise estratégica"
	description="Tendências, distribuição e concentração da demanda no período."
>
	<DashboardPanel
		level={3}
		title="Evolução de entradas x conclusões"
		description={`Solicitações criadas e concluídas ${formatGranularityLabel(granularity)}.`}
	>
		{#if hasFlow}
			<DashboardSeriesChart
				labels={flow.map((point) => formatPeriodLabel(point.period, granularity))}
				series={[
					{
						label: 'Criadas',
						values: flow.map((point) => point.created),
						color: palette.secondary,
						type: 'line'
					},
					{
						label: 'Concluídas',
						values: flow.map((point) => point.completed),
						color: statusColors.success,
						type: 'line'
					}
				]}
				labelHeader="Período"
				textColor={palette.textSecondary}
				gridColor={palette.border}
				ariaLabel="Solicitações criadas e concluídas por período"
			/>
		{:else}
			<DashboardEmptyState message="Nenhuma solicitação foi criada ou concluída no período." />
		{/if}
	</DashboardPanel>

	<div class="distribution-grid">
		<DashboardPanel
			level={3}
			title="Distribuição por status"
			description="Situação das solicitações ao final do período, na ordem do fluxo."
		>
			{#if strategic.statusAtPeriodEnd.length > 0}
				<DashboardChart
					type="bar"
					horizontal
					height={Math.max(320, strategic.statusAtPeriodEnd.length * 34)}
					labels={strategic.statusAtPeriodEnd.map((metric) => metric.name)}
					values={strategic.statusAtPeriodEnd.map((metric) => metric.count)}
					colors={strategic.statusAtPeriodEnd.map((metric) => statusColors[metric.tone])}
					textColor={palette.textSecondary}
					gridColor={palette.border}
					ariaLabel="Quantidade de solicitações por status ao final do período"
				/>
			{:else}
				<DashboardEmptyState message="Não há solicitações até o fim do período." />
			{/if}
		</DashboardPanel>

		<DashboardPanel
			level={3}
			title="Distribuição por prioridade"
			description="Solicitações criadas no período, incluindo as não priorizadas."
		>
			{#if prioritiesBySeverity.length > 0}
				<DashboardChart
					type="doughnut"
					labels={prioritiesBySeverity.map((metric) => metric.label)}
					values={prioritiesBySeverity.map((metric) => metric.count)}
					colors={prioritiesBySeverity.map((metric) => priorityColors[metric.label])}
					textColor={palette.textSecondary}
					gridColor={palette.border}
					ariaLabel="Quantidade de solicitações criadas por prioridade"
				/>
			{:else}
				<DashboardEmptyState message="Nenhuma solicitação foi criada no período." />
			{/if}
		</DashboardPanel>
	</div>

	<DashboardPanel
		level={3}
		title="Pareto por categoria"
		description="Categorias que concentram a demanda criada no período, com o percentual acumulado."
	>
		{#if pareto.length > 0}
			<DashboardSeriesChart
				labels={pareto.map((category) => category.name)}
				series={[
					{
						label: 'Solicitações',
						values: pareto.map((category) => category.count),
						color: palette.secondary,
						type: 'bar'
					},
					{
						label: '% acumulado',
						values: pareto.map((category) => category.cumulativeShare),
						color: statusColors.warning,
						type: 'line',
						axis: 'percent'
					}
				]}
				height={Math.max(320, pareto.length * 40)}
				textColor={palette.textSecondary}
				gridColor={palette.border}
				ariaLabel="Solicitações criadas por categoria, com percentual acumulado"
			/>
		{:else}
			<DashboardEmptyState message="Nenhuma solicitação foi criada no período." />
		{/if}
	</DashboardPanel>
</DashboardSection>

<style>
	.distribution-grid {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(300px, 1fr);
		gap: var(--spacing-md);
		align-items: stretch;
	}

	.distribution-grid :global(.panel) {
		height: 100%;
	}

	@media (max-width: 760px) {
		.distribution-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
