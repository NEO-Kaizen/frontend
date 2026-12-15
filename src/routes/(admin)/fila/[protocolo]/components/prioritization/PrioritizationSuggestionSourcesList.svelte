<script lang="ts">
	import type {
		PrioritizationSignalField,
		PrioritizationSuggestionCriterion
	} from '$lib/types/prioritization';
	import PrioritizationDefaultBadge from './PrioritizationDefaultBadge.svelte';

	interface Props {
		criteria: PrioritizationSuggestionCriterion[];
	}

	let { criteria }: Props = $props();

	const SOURCE_LABELS: Record<PrioritizationSignalField, string> = {
		operationalImpact: 'Impacto operacional',
		perceivedCriticality: 'Criticidade percebida',
		hasManualControls: 'Controles manuais',
		mainRisks: 'Riscos principais',
		desiredDeadline: 'Prazo desejado',
		executionFrequency: 'Frequência de execução',
		approximateVolume: 'Volume aproximado',
		peopleInvolved: 'Pessoas envolvidas',
		estimatedMonthlyEffort: 'Esforço mensal estimado',
		averageDuration: 'Duração média',
		clientImpact: 'Impacto no cliente',
		dependsOnOtherAreas: 'Depende de outras áreas',
		otherAreasDetail: 'Detalhe das áreas',
		justification: 'Justificativa da solicitação',
		requestType: 'Tipo de solicitação',
		preliminaryComplexity: 'Complexidade preliminar',
		processSteps: 'Etapas do processo',
		systemsUsed: 'Sistemas utilizados'
	};
</script>

<ul class="signals-list">
	{#each criteria as criterion (criterion.id)}
		<li class="signal-group">
			<span class="signal-criterion">{criterion.name}</span>
			<ul class="source-list">
				{#each criterion.sources as source (source.field)}
					<li class="source-row">
						<span class="source-label">{SOURCE_LABELS[source.field]}</span>
						<span class="source-detail">peso {source.weight}</span>
						<span class="source-detail">sinal {source.score}</span>
						{#if source.isDefault}
							<PrioritizationDefaultBadge />
						{/if}
					</li>
				{/each}
			</ul>
		</li>
	{/each}
</ul>
<p class="default-legend">
	<PrioritizationDefaultBadge />
	Sinal ausente; sinal neutro 3.
</p>

<style>
	.signals-list,
	.source-list {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.signals-list {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
	}

	.signal-group {
		padding: var(--spacing-sm);
		border-radius: var(--radius-sm);
		background: var(--white);
	}

	.signal-criterion {
		display: block;
		flex: 1;
		min-width: 140px;
		margin-bottom: 4px;
		color: var(--black);
		font-size: 12px;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.source-list {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.source-row {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--spacing-sm);
		font-size: 12px;
	}

	.source-label {
		flex: 1;
		min-width: 140px;
		color: var(--text-color-primary);
		overflow-wrap: anywhere;
	}

	.source-detail {
		color: var(--gray);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.default-legend {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--spacing-xs);
		margin: var(--spacing-sm) 0 0;
		color: var(--gray);
		font-size: 12px;
		line-height: 1.4;
	}
</style>
