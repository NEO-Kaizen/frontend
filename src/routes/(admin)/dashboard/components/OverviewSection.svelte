<script lang="ts">
	// Card de SLA oculto temporariamente (ver comentário no markup).
	// import DashboardEmptyState from '$lib/components/dashboard/DashboardEmptyState.svelte';
	import DashboardSection from '$lib/components/dashboard/DashboardSection.svelte';
	import DashboardStatGroup from '$lib/components/dashboard/DashboardStatGroup.svelte';
	import type { DashboardIndicators } from '$lib/types/dashboard';
	import type { MetricItem } from '$lib/types/metrics';
	// `formatRate` volta ao import junto com o card de SLA.
	import {
		formatOptionalDuration,
		formatCount,
		formatPeriodRange
	} from '$lib/utils/dashboard-format';

	// Visão geral do período em três grupos lado a lado: volume, SLA e tempos
	// médios. Sem SLA configurado (`sla === null`), o grupo de SLA mostra um
	// aviso; os tempos médios não dependem do SLA e continuam visíveis.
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

	// Card de SLA oculto temporariamente (ver comentário no markup).
	// const alertWindowText = $derived(
	// 	indicators.settings.slaAlertWindowMs === null
	// 		? 'dentro da janela de alerta do SLA'
	// 		: `em até ${formatOptionalDuration(indicators.settings.slaAlertWindowMs)}`
	// );
	//
	// const slaMetrics = $derived.by<MetricItem[]>(() => {
	// 	const { sla } = indicators;
	// 	if (!sla) return [];
	//
	// 	return [
	// 		{
	// 			label: 'Taxa de cumprimento',
	// 			value: formatRate(sla.complianceRate),
	// 			iconName: 'validate',
	// 			tone: 'green',
	// 			description:
	// 				'Concluídas dentro do prazo, entre as concluídas no período que têm SLA aplicável.'
	// 		},
	// 		{
	// 			label: 'Em risco de atraso',
	// 			value: formatCount(sla.atRisk),
	// 			iconName: 'schedule',
	// 			tone: 'orange',
	// 			description: `Abertas com o prazo vencendo ${alertWindowText}.`
	// 		},
	// 		{
	// 			label: 'Fora do prazo',
	// 			value: formatCount(sla.completedLate),
	// 			iconName: 'error',
	// 			tone: 'danger',
	// 			description: 'Concluídas no período depois do vencimento do SLA.'
	// 		}
	// 	];
	// });

	const timeMetrics = $derived<MetricItem[]>([
		{
			label: 'Atendimento',
			value: formatOptionalDuration(indicators.serviceTimes.averageHandlingMs),
			iconName: 'assignment',
			tone: 'indigo',
			description: 'Da primeira atribuição a um responsável até a conclusão.'
		},
		{
			label: 'Primeira resposta',
			value: formatOptionalDuration(indicators.serviceTimes.averageFirstResponseMs),
			iconName: 'send',
			tone: 'blue',
			description: 'Da criação da solicitação até o registro da triagem.'
		},
		{
			label: 'Resolução',
			value: formatOptionalDuration(indicators.serviceTimes.averageResolutionMs),
			iconName: 'calendarCheck',
			tone: 'neutral',
			description: 'Da criação da solicitação até a conclusão.'
		}
	]);
</script>

<DashboardSection
	title="Visão geral do período"
	description={`Período: ${formatPeriodRange(indicators.period.startAt, indicators.period.endAt)}.`}
>
	<div class="overview-grid">
		<DashboardStatGroup title="Volume" metrics={overviewMetrics} />

		<!-- Card de SLA oculto temporariamente: o SLA ainda não foi implementado.
			Para reexibir, descomente este bloco e os trechos marcados no script.
		<DashboardStatGroup title="SLA" metrics={slaMetrics}>
			<DashboardEmptyState
				title="SLA não configurado"
				message="Cumprimento, risco de atraso e fora do prazo aparecem aqui quando o SLA estiver disponível."
			/>
		</DashboardStatGroup>
		-->

		<DashboardStatGroup title="Tempos médios" metrics={timeMetrics} />
	</div>
</DashboardSection>

<style>
	.overview-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
		gap: var(--spacing-md);
		align-items: stretch;
	}
</style>
