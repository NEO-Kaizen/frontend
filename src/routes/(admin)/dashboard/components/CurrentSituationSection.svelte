<script lang="ts">
	import MetricsSummary from '$lib/components/MetricsSummary.svelte';
	import DashboardSection from '$lib/components/dashboard/DashboardSection.svelte';
	import type { DashboardSummary } from '$lib/types/dashboard';
	import type { MetricItem } from '$lib/types/metrics';
	import { formatCount } from '$lib/utils/dashboard-format';

	// Cards de situação atual: retrato da operação inteira agora. Por decisão
	// do Produto, não seguem nenhum filtro (inclusive o período).
	interface Props {
		summary: DashboardSummary;
	}

	let { summary }: Props = $props();

	const metrics = $derived<MetricItem[]>([
		{
			label: 'Total de solicitações',
			value: formatCount(summary.total),
			iconName: 'queueSummary',
			tone: 'indigo',
			description: 'Todas as solicitações registradas.'
		},
		{
			label: 'Abertas no momento',
			value: formatCount(summary.open),
			iconName: 'queueChart',
			tone: 'blue',
			description: 'Solicitações em andamento agora, sem contar concluídas e canceladas.'
		},
		{
			label: 'Encerradas',
			value: formatCount(summary.closed),
			iconName: 'check',
			tone: 'green',
			description: 'Solicitações concluídas ou canceladas.'
		},
		{
			label: 'Atrasadas',
			value: formatCount(summary.overdue),
			iconName: 'warning',
			tone: 'danger',
			description:
				summary.overdue === null
					? 'SLA não configurado: o prazo de atendimento ainda não está disponível.'
					: 'Abertas com o prazo de SLA vencido.'
		},
		{
			label: 'Sem responsável',
			value: formatCount(summary.unassigned),
			iconName: 'person',
			tone: 'orange',
			description: 'Abertas sem responsável atribuído.'
		}
	]);
</script>

<DashboardSection
	title="Situação atual"
	description="Retrato da operação neste momento."
	notice="Não segue os filtros"
>
	<MetricsSummary {metrics} />
</DashboardSection>
