<script lang="ts">
	import type { Snippet } from 'svelte';
	import IconBadge from '$lib/components/IconBadge.svelte';
	import InfoTip from '$lib/components/InfoTip.svelte';
	import type { MetricItem } from '$lib/types/metrics';

	// Grupo compacto de indicadores em um único painel. `row` alinha os números
	// lado a lado (faixa); `list` empilha rótulo e valor em linhas. Sem
	// indicadores, `children` ocupa o lugar da lista (ex.: SLA não configurado).
	interface Props {
		title: string;
		metrics: MetricItem[];
		layout?: 'row' | 'list';
		description?: string;
		notice?: string;
		level?: 2 | 3;
		children?: Snippet;
	}

	let {
		title,
		metrics,
		layout = 'list',
		description,
		notice,
		level = 3,
		children
	}: Props = $props();

	const headingId = $props.id();
</script>

<section class="stat-group" aria-labelledby={headingId}>
	<header>
		<div class="title-row">
			<svelte:element this={`h${level}`} id={headingId} class="group-title">
				{title}
			</svelte:element>
			{#if notice}
				<span class="notice">{notice}</span>
			{/if}
		</div>
		{#if description}
			<p class="description">{description}</p>
		{/if}
	</header>

	{#if metrics.length > 0}
		<dl class={['stats', layout]}>
			{#each metrics as metric (metric.label)}
				<div class="stat">
					<IconBadge iconName={metric.iconName} variant={metric.tone} />
					<dt class="stat-label">
						{#if metric.description}
							{@const lastSpace = metric.label.lastIndexOf(' ')}
							<!-- A última palavra e o ícone de ajuda quebram juntos. -->
							{metric.label.slice(0, lastSpace + 1)}<span class="label-end"
								>{metric.label.slice(lastSpace + 1)}<InfoTip
									label={`Sobre ${metric.label}`}
									text={metric.description}
								/></span
							>
						{:else}
							{metric.label}
						{/if}
					</dt>
					<dd class="stat-value">{metric.value}</dd>
				</div>
			{/each}
		</dl>
	{:else}
		{@render children?.()}
	{/if}
</section>

<style>
	.stat-group {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		min-width: 0;
		padding: var(--spacing-md);
		background: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-md);
		box-shadow: var(--regular-shadow);
		box-sizing: border-box;
	}

	header {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--spacing-sm);
	}

	.group-title {
		font: var(--label);
		font-size: 1rem;
		color: var(--heading-color);
	}

	.description {
		font-size: 0.8125rem;
		color: var(--gray);
	}

	.notice {
		padding: 2px 10px;
		font-size: 0.75rem;
		color: var(--primary-color);
		background: var(--status-blue-bg);
		border-radius: 999px;
	}

	.stat {
		display: grid;
		align-items: center;
		gap: 2px var(--spacing-sm);
		min-width: 0;
	}

	.stat :global(.icon-badge) {
		grid-area: icon;
	}

	/* Bloco com o ícone de ajuda em linha: se o rótulo quebrar, o ícone segue
	   o fim do texto em vez de virar uma coluna solta à direita. */
	.stat-label {
		grid-area: label;
		min-width: 0;
		font-size: 0.8125rem;
		color: var(--text-color-secondary);
	}

	.label-end {
		white-space: nowrap;
	}

	.stat-label :global(.info-tip-container) {
		margin-left: var(--spacing-xs);
	}

	.stat-value {
		grid-area: value;
		font-size: 1.125rem;
		font-weight: 700;
		line-height: 1.2;
		color: var(--text-color-primary);
		white-space: nowrap;
	}

	/* Faixa: indicadores lado a lado, separados por um divisor vertical. */
	.stats.row {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
		gap: var(--spacing-sm) 0;
	}

	.stats.row .stat {
		grid-template-columns: auto minmax(0, 1fr);
		grid-template-areas:
			'icon label'
			'icon value';
		padding: 0 var(--spacing-sm);
		border-left: var(--border-default);
	}

	.stats.row .stat:first-child {
		padding-left: 0;
		border-left: none;
	}

	/* Lista: uma linha por indicador, valor alinhado à direita. */
	.stats.list {
		display: flex;
		flex-direction: column;
	}

	.stats.list .stat {
		grid-template-columns: auto minmax(0, 1fr) auto;
		grid-template-areas: 'icon label value';
		padding: var(--spacing-xs) 0;
	}

	.stats.list .stat + .stat {
		border-top: var(--border-default);
	}

	@media (max-width: 760px) {
		.stats.row {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		.stats.row .stat,
		.stats.row .stat:first-child {
			padding: 0;
			border-left: none;
		}
	}
</style>
