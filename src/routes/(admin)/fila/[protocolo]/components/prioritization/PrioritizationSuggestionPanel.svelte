<script lang="ts">
	import { onMount } from 'svelte';
	import Icon from '$lib/components/Icon.svelte';
	import type { PrioritizationSuggestion } from '$lib/types/prioritization';

	interface Props {
		suggestion: PrioritizationSuggestion;
	}

	let { suggestion }: Props = $props();

	const uid = $props.id();
	const titleId = `suggestion-title-${uid}`;

	let panelEl = $state<HTMLElement | null>(null);

	onMount(() => {
		panelEl?.focus();
	});
</script>

<section bind:this={panelEl} class="suggestion-summary" tabindex="-1" aria-labelledby={titleId}>
	<header class="summary-header">
		<div class="title-block">
			<h3 id={titleId}>
				<Icon iconName="info" iconSize="sm" />
				Sugestão de prioridade
			</h3>
			<div class="badges" role="group" aria-label="Natureza da sugestão">
				<span class="badge automatic">Automática</span>
				<span class="badge non-binding">Não vinculativa</span>
			</div>
		</div>

		<div
			class="score-block"
			role="group"
			aria-label={`Score sugerido: ${suggestion.score} de ${suggestion.maxScore}. Classificação: ${suggestion.classification}`}
		>
			<span class="score-value">{suggestion.score}</span>
			<span class="score-max">/ {suggestion.maxScore}</span>
			<span class="classification">· {suggestion.classification}</span>
		</div>
	</header>

	<div class="summary-footer">
		<p class="interaction-legend">
			<span class="legend-item">
				<span class="legend-swatch suggested" aria-hidden="true"></span>
				Roxo: nota sugerida
			</span>
			<span class="legend-item">
				<span class="legend-swatch selected" aria-hidden="true"></span>
				Azul preenchido: sua escolha
			</span>
		</p>
		<span class="rules-version">Regras: {suggestion.rulesVersion}</span>
	</div>
</section>

<style>
	.suggestion-summary {
		margin-top: var(--spacing-md);
		padding-top: var(--spacing-md);
		border-top: 1px solid var(--suggestion-accent-border);
	}

	.suggestion-summary:focus {
		outline: none;
	}

	.suggestion-summary:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.summary-header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--spacing-sm);
	}

	.title-block {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
		min-width: 0;
	}

	h3 {
		display: inline-flex;
		align-items: center;
		gap: var(--spacing-xs);
		margin: 0;
		color: var(--suggestion-accent-text);
		font-family: var(--font-montserrat);
		font-size: 14px;
		font-weight: 700;
	}

	.badges {
		display: flex;
		flex-wrap: wrap;
		gap: var(--spacing-xs);
	}

	.badge {
		display: inline-flex;
		align-items: center;
		padding: 1px 6px;
		border-radius: 999px;
		font-size: 11px;
		font-weight: 700;
		line-height: 1.4;
	}

	.badge.automatic {
		background: var(--status-green-bg);
		border: 1px solid var(--status-green);
		color: var(--status-green);
	}

	.badge.non-binding {
		background: var(--status-yellow-bg);
		border: 1px solid var(--status-yellow);
		color: var(--status-yellow);
	}

	.score-block {
		display: inline-flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 4px;
		padding: 4px var(--spacing-sm);
		border: 1px solid var(--suggestion-accent-border);
		border-radius: var(--radius-sm);
		background: var(--white);
	}

	.score-value {
		color: var(--suggestion-accent-text);
		font-size: 22px;
		font-weight: 800;
		line-height: 1;
	}

	.score-max {
		color: var(--gray);
		font-size: 12px;
		font-weight: 600;
	}

	.classification {
		color: var(--suggestion-accent-text);
		font-size: 12px;
		font-weight: 700;
	}

	.summary-footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--spacing-sm);
		margin-top: var(--spacing-sm);
	}

	.interaction-legend {
		display: flex;
		flex-wrap: wrap;
		gap: var(--spacing-sm);
		margin: 0;
		color: var(--gray);
		font-size: 11px;
		line-height: 1.4;
	}

	.legend-item {
		display: inline-flex;
		align-items: center;
		gap: 5px;
	}

	.legend-swatch {
		display: inline-block;
		width: 12px;
		height: 12px;
		border-radius: 3px;
	}

	.legend-swatch.suggested {
		border: 2px solid var(--suggestion-accent);
		background: var(--suggestion-accent-bg);
	}

	.legend-swatch.selected {
		border: 1px solid var(--primary-color);
		background: var(--primary-color);
	}

	.rules-version {
		color: var(--gray);
		font-size: 11px;
	}

	@media (max-width: 640px) {
		.summary-header {
			flex-direction: column;
			align-items: stretch;
		}

		.score-block {
			width: 100%;
			box-sizing: border-box;
		}
	}
</style>
