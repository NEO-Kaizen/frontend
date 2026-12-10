<script lang="ts">
	import type { SlaReportTimeBasis } from '$lib/types/sla-report';

	interface Props {
		timeBasis: SlaReportTimeBasis;
	}

	let { timeBasis }: Props = $props();
</script>

<!-- Fase A: sem motor de SLA não há prazos, atrasos nem conformidade. -->
<div class="notice" role="note">
	<p>
		<strong>Atrasos e cumprimento de prazo ainda não estão disponíveis.</strong>
		Eles chegam com o cálculo de SLA. Por enquanto, o relatório mostra tempos e acúmulos.
	</p>
	{#if timeBasis === 'calendar'}
		<p>
			Os tempos estão em <strong>tempo corrido</strong>: incluem noites, fins de semana e feriados.
		</p>
	{/if}
</div>

<style>
	.notice {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: var(--spacing-md);
		background: var(--white);
		border: var(--border-default);
		border-left: 4px solid var(--secondary-color);
		border-radius: var(--radius-md);
		color: var(--gray);
	}

	strong {
		color: var(--text-color-primary);
	}
</style>
