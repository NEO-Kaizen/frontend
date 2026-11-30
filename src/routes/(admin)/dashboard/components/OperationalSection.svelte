<script lang="ts">
	import MetricsSummary from '$lib/components/MetricsSummary.svelte';
	import DashboardSection from '$lib/components/dashboard/DashboardSection.svelte';
	import type { DashboardOperationalMetrics, DashboardSettings } from '$lib/types/dashboard';
	import type { MetricItem } from '$lib/types/metrics';
	import { formatAverageDuration, formatCount, formatRate } from '$lib/utils/dashboard-format';

	// Diagnóstico operacional: situação ao final do período selecionado.
	interface Props {
		operational: DashboardOperationalMetrics;
		settings: DashboardSettings;
	}

	let { operational, settings }: Props = $props();

	const metrics = $derived<MetricItem[]>([
		{
			label: 'Backlog acumulado',
			value: formatCount(operational.backlog),
			iconName: 'inbox',
			tone: 'indigo',
			description: 'Solicitações ainda abertas ao final do período.'
		},
		{
			label: 'Taxa de resolução',
			value: formatRate(operational.resolutionRate),
			iconName: 'autorenew',
			tone: 'green',
			description:
				'Concluídas no período em relação ao backlog do início do período somado às novas solicitações.'
		},
		{
			label: 'Sem responsável',
			value: formatCount(operational.unassigned),
			iconName: 'person',
			tone: 'orange',
			description: 'Abertas sem responsável atribuído ao final do período.'
		},
		{
			label: 'Sem atualização',
			value: formatCount(operational.stale),
			iconName: 'pending',
			tone: 'danger',
			description: `Abertas sem nenhuma atualização há mais de ${formatAverageDuration(settings.inactivityThresholdMs)}.`
		}
	]);
</script>

<DashboardSection
	title="Diagnóstico operacional"
	description="Trabalho pendente e solicitações paradas ou sem direcionamento ao final do período."
>
	<MetricsSummary {metrics} />
</DashboardSection>
