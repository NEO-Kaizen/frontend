<script lang="ts">
	import type { PrioritizationSuggestionCriterion } from '$lib/types/prioritization';
	import PrioritizationDefaultBadge from './PrioritizationDefaultBadge.svelte';

	interface Props {
		criteria: PrioritizationSuggestionCriterion[];
	}

	let { criteria }: Props = $props();
</script>

<ul class="criteria-list">
	{#each criteria as criterion (criterion.id)}
		<li class="criterion-row">
			<span class="criterion-name">{criterion.name}</span>
			<span class="note-badge">Nota {criterion.note}</span>
			{#if criterion.isDefault}
				<PrioritizationDefaultBadge />
			{/if}
		</li>
	{/each}
</ul>
<p class="default-legend">
	<PrioritizationDefaultBadge />
	Sem sinal de evidência; nota neutra 3.
</p>

<style>
	.criteria-list {
		display: flex;
		flex-direction: column;
		gap: 4px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.criterion-row {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--spacing-sm);
		padding: 6px var(--spacing-sm);
		border-radius: var(--radius-sm);
		background: var(--white);
	}

	.criterion-name {
		flex: 1;
		min-width: 140px;
		font-size: var(--suggestion-body-size, 13px);
		font-weight: 600;
		color: var(--black);
		overflow-wrap: anywhere;
	}

	.note-badge {
		padding: var(--suggestion-note-padding, 2px 8px);
		border: 1px solid var(--secondary-color);
		border-radius: var(--suggestion-pill-radius, 999px);
		color: var(--secondary-color);
		font-size: 12px;
		font-weight: 700;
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
