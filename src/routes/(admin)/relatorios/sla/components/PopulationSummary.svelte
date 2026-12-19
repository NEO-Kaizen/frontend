<script lang="ts">
	import type { SlaReportResponse } from '$lib/types/sla-report';
	import { formatDateTime } from '$lib/utils/dates';

	interface Props {
		report: Pick<SlaReportResponse, 'population' | 'calculatedAt' | 'timeBasis'>;
	}

	let { report }: Props = $props();

	const requestCount = $derived(report.population.requestCount);
	const unreconstructableCount = $derived(report.population.unreconstructableCount);
</script>

<section class="population" aria-label="Solicitações analisadas">
	<p class="total">
		<strong>{requestCount}</strong>
		{requestCount === 1
			? 'solicitação criada no período analisada'
			: 'solicitações criadas no período analisadas'}
	</p>

	<div class="details">
		{#if unreconstructableCount > 0}
			<p>
				{unreconstructableCount === 1
					? '1 sem histórico completo ficou fora dos tempos.'
					: `${unreconstructableCount} sem histórico completo ficaram fora dos tempos.`}
			</p>
		{/if}
		{#if report.timeBasis === 'calendar'}
			<p>Tempo corrido: inclui noites, fins de semana e feriados.</p>
		{/if}
		<p>Calculado em {formatDateTime(report.calculatedAt)}.</p>
	</div>
</section>

<style>
	.population {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--spacing-md) var(--spacing-xl);
		padding: var(--spacing-lg);
		background: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-md);
		box-shadow: var(--regular-shadow);
	}

	.total {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--spacing-sm);
		color: var(--text-color-primary);
		font-weight: 600;
	}

	.total strong {
		color: var(--heading-color);
		font-size: 2.5rem;
		font-weight: 700;
		line-height: 1;
		font-variant-numeric: tabular-nums;
	}

	.details {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.details p {
		color: var(--gray);
		font-size: 0.875rem;
	}
</style>
