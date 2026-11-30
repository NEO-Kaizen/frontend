<script lang="ts">
	import type { DuplicateAlertItem } from '$lib/types/duplicate';

	interface Props {
		relatedRequests: DuplicateAlertItem[];
	}

	let { relatedRequests }: Props = $props();
</script>

{#if relatedRequests.length > 0}
	<section class="related-requests" aria-labelledby="related-requests-heading">
		<h2 id="related-requests-heading">Solicitações com características em comum</h2>

		<ul class="related-list" role="list">
			{#each relatedRequests as relatedRequest (relatedRequest.publicId)}
				<li class="related-item">
					<h3>{relatedRequest.title}</h3>
					<p class="summary">{relatedRequest.summary}</p>
					<dl class="metadata">
						<div>
							<dt>Categoria</dt>
							<dd>{relatedRequest.category}</dd>
						</div>
						<div>
							<dt>Status</dt>
							<dd>{relatedRequest.status}</dd>
						</div>
						<div>
							<dt>Período</dt>
							<dd>{relatedRequest.period}</dd>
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
		margin: 0 0 var(--spacing-md);
		color: var(--heading-color);
		font-family: var(--font-montserrat);
		font-size: 18px;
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
		margin: 0 0 var(--spacing-sm);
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
		gap: var(--spacing-sm) var(--spacing-lg);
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
