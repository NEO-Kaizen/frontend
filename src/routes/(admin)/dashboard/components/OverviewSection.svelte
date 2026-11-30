<script lang="ts">
	import MetricsSummary from '$lib/components/MetricsSummary.svelte';
	import DashboardEmptyState from '$lib/components/dashboard/DashboardEmptyState.svelte';
	import DashboardSection from '$lib/components/dashboard/DashboardSection.svelte';
	import type { DashboardIndicators } from '$lib/types/dashboard';
	import type { MetricItem } from '$lib/types/metrics';
	import {
		formatAverageDuration,
		formatCount,
		formatPeriodRange,
		formatRate
	} from '$lib/utils/dashboard-format';

	// Visão geral do período + subseção de SLA. Sem SLA configurado
	// (`sla === null`), os indicadores de prazo dão lugar a um aviso; os tempos
	// médios não dependem do SLA e continuam visíveis.
	interface Props {
		indicators: DashboardIndicators;
	}

	let { indicators }: Props = $props();

	const overviewMetrics = $derived<MetricItem[]>([
		{
			label: 'Novas solicitações',
			value: formatCount(indicators.overview.created),
			iconName: 'addCircle',
			tone: 'blue',
			description: 'Solicitações criadas no período.'
		},
		{
			label: 'Concluídas',
			value: formatCount(indicators.overview.completed),
			iconName: 'check',
			tone: 'green',
			description: 'Solicitações concluídas no período. Canceladas não contam.'
		},
		{
			label: 'Atrasadas',
			value: formatCount(indicators.overview.overdue),
			iconName: 'warning',
			tone: 'danger',
			description:
				indicators.overview.overdue === null
					? 'SLA não configurado: o prazo de atendimento ainda não está disponível.'
					: 'Ainda abertas ao final do período, com o prazo de SLA vencido.'
		}
	]);

	const alertWindowText = $derived(
		indicators.settings.slaAlertWindowMs === null
			? 'dentro da janela de alerta do SLA'
			: `em até ${formatAverageDuration(indicators.settings.slaAlertWindowMs)}`
	);

	const slaMetrics = $derived.by<MetricItem[]>(() => {
		const { sla } = indicators;
		if (!sla) return [];

		return [
			{
				label: 'Taxa de cumprimento',
				value: formatRate(sla.complianceRate),
				iconName: 'validate',
				tone: 'green',
				description:
					'Concluídas dentro do prazo, entre as concluídas no período que têm SLA aplicável.'
			},
			{
				label: 'Em risco de atraso',
				value: formatCount(sla.atRisk),
				iconName: 'schedule',
				tone: 'orange',
				description: `Abertas com o prazo vencendo ${alertWindowText}.`
			},
			{
				label: 'Fora do prazo',
				value: formatCount(sla.completedLate),
				iconName: 'error',
				tone: 'danger',
				description: 'Concluídas no período depois do vencimento do SLA.'
			}
		];
	});

	const timeMetrics = $derived<MetricItem[]>([
		{
			label: 'Tempo médio de atendimento',
			value: formatAverageDuration(indicators.serviceTimes.averageHandlingMs),
			iconName: 'assignment',
			tone: 'indigo',
			description: 'Da primeira atribuição a um responsável até a conclusão.'
		},
		{
			label: 'Tempo médio de primeira resposta',
			value: formatAverageDuration(indicators.serviceTimes.averageFirstResponseMs),
			iconName: 'send',
			tone: 'blue',
			description: 'Da criação da solicitação até o registro da triagem.'
		},
		{
			label: 'Tempo médio de resolução',
			value: formatAverageDuration(indicators.serviceTimes.averageResolutionMs),
			iconName: 'calendarCheck',
			tone: 'neutral',
			description: 'Da criação da solicitação até a conclusão.'
		}
	]);
</script>

<DashboardSection
	title="Visão geral"
	description={`Período: ${formatPeriodRange(indicators.period.startAt, indicators.period.endAt)}.`}
>
	<MetricsSummary metrics={overviewMetrics} />

	<DashboardSection
		level={3}
		title="Indicadores de SLA"
		description="Cumprimento dos prazos e tempos de atendimento no período."
	>
		{#if indicators.sla}
			<MetricsSummary metrics={slaMetrics} />
		{:else}
			<DashboardEmptyState
				title="SLA não configurado"
				message="Taxa de cumprimento, risco de atraso e fora do prazo aparecem aqui assim que o SLA estiver disponível."
			/>
		{/if}

		<MetricsSummary metrics={timeMetrics} />
	</DashboardSection>
</DashboardSection>
