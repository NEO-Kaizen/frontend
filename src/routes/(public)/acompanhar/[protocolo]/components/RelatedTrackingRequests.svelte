<script lang="ts">
	import type { DuplicateAlertItem } from '$lib/types/duplicate';

	interface Props {
		items: DuplicateAlertItem[];
	}

	let { items }: Props = $props();
</script>

{#if items.length > 0}
	<section class="related-requests" aria-labelledby="related-requests-heading">
		<h2 id="related-requests-heading">Solicitações com características em comum</h2>
		<p class="explanation">Outras solicitações podem tratar de necessidades semelhantes.</p>

		<ul class="related-list">
			{#each items.slice(0, 5) as item (item.publicId)}
				<li class="related-item">
					<h3>{item.title}</h3>
					<p class="summary">{item.summary}</p>
					<dl class="metadata">
						<div>
							<dt>Categoria</dt>
							<dd>{item.category}</dd>
						</div>
						<div>
							<dt>Status</dt>
							<dd>{item.status}</dd>
						</div>
						<div>
							<dt>Período</dt>
							<dd>{item.period}</dd>
						</div>
					</dl>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	.related-requests {
		margin-top: var(--spacing-lg);
		padding: var(--spacing-lg);
		background: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-sm);
		font-family: var(--font-inter);
	}

	h2 {
		margin: 0 0 8px;
		color: var(--heading-color);
		font-family: var(--font-montserrat);
		font-size: 18px;
	}

	.explanation {
		margin: 0 0 var(--spacing-md);
		color: var(--gray);
		font-size: 14px;
		line-height: 1.5;
	}

	.related-list {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: var(--spacing-md);
	}

	.related-item {
		padding: var(--spacing-md);
		border: var(--border-default);
		border-radius: var(--radius-sm);
		background: var(--background-color);
		min-width: 0;
	}

	h3 {
		margin: 0 0 8px;
		font-size: 15px;
		font-weight: 700;
		color: var(--heading-color);
	}

	.summary {
		margin: 0 0 var(--spacing-sm);
		color: var(--black);
		font-size: 14px;
		line-height: 1.5;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.metadata {
		display: flex;
		flex-wrap: wrap;
		gap: 8px var(--spacing-lg);
		margin: 0;
	}

	.metadata div {
		min-width: 0;
	}

	dt {
		color: var(--gray);
		font-size: 12px;
		font-weight: 600;
	}

	dd {
		margin: 2px 0 0;
		color: var(--black);
		font-size: 13px;
		overflow-wrap: anywhere;
	}
</style>
