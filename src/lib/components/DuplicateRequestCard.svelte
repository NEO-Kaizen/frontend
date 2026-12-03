<script lang="ts">
	import type { DuplicateAlertItem } from '$lib/types/duplicate';

	interface Props {
		duplicateRequest: DuplicateAlertItem;
		titleTag?: 'p' | 'h3';
		variant?: 'alert' | 'tracking';
	}

	let { duplicateRequest, titleTag = 'p', variant = 'alert' }: Props = $props();

	const isTracking = $derived(variant === 'tracking');
</script>

<svelte:element this={titleTag} class="duplicate-title" class:tracking={isTracking}>
	{duplicateRequest.title}
</svelte:element>

{#if duplicateRequest.summary}
	<p class="duplicate-summary" class:tracking={isTracking}>
		{duplicateRequest.summary}
	</p>
{/if}

<dl class="duplicate-meta" class:tracking={isTracking}>
	<div>
		<dt>Categoria</dt>
		<dd>{duplicateRequest.category}</dd>
	</div>
	<div>
		<dt>Status</dt>
		<dd>{duplicateRequest.status}</dd>
	</div>
	<div>
		<dt>Período</dt>
		<dd>{duplicateRequest.period}</dd>
	</div>
</dl>

<style>
	.duplicate-title {
		margin: 0;
		font: var(--h4);
		color: var(--heading-color);
	}

	.duplicate-title.tracking {
		margin: 0 0 var(--spacing-sm);
		font-size: 15px;
		font-weight: 700;
	}

	.duplicate-summary {
		margin: 0;
		font: var(--paragrafo);
		font-size: 14px;
		color: var(--black);
	}

	.duplicate-summary.tracking {
		margin: 0 0 var(--spacing-sm);
		line-height: 1.5;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.duplicate-meta {
		display: flex;
		flex-wrap: wrap;
		gap: var(--spacing-sm) var(--spacing-md);
		margin: var(--spacing-xs) 0 0;
	}

	.duplicate-meta.tracking {
		gap: var(--spacing-sm) var(--spacing-lg);
		margin: 0;
	}

	.duplicate-meta div {
		display: flex;
		gap: var(--spacing-xs);
		font: var(--label);
		font-size: 13px;
	}

	.duplicate-meta.tracking div {
		display: block;
		min-width: 0;
		font: inherit;
	}

	.duplicate-meta dt {
		color: var(--gray);
	}

	.duplicate-meta dt::after {
		content: ':';
	}

	.duplicate-meta.tracking dt {
		font-size: 12px;
		font-weight: 600;
	}

	.duplicate-meta.tracking dt::after {
		content: none;
	}

	.duplicate-meta dd {
		margin: 0;
		color: var(--black);
	}

	.duplicate-meta.tracking dd {
		margin: 2px 0 0;
		font-size: 13px;
		overflow-wrap: anywhere;
	}
</style>
