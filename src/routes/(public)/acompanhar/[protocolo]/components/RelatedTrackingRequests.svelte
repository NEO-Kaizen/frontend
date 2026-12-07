<script lang="ts">
	import DuplicateRequestCard from '$lib/components/DuplicateRequestCard.svelte';
	import type { DuplicateAlertItem } from '$lib/types/duplicate';

	interface Props {
		relatedRequests: DuplicateAlertItem[];
	}

	let { relatedRequests }: Props = $props();

	// Exceção deliberada ao docs/03 §7.5: a seção é informativa e o contrato
	// #271 manda ocultá-la em vazio/erro, sem loading, erro visível ou toast.
</script>

{#if relatedRequests.length > 0}
	<section class="related-requests" aria-labelledby="related-requests-heading">
		<details class="related-details" open>
			<summary class="related-summary">
				<span class="chevron" aria-hidden="true">▸</span>
				<h2 id="related-requests-heading">Possíveis duplicidades</h2>
			</summary>

			<ul class="related-list" role="list">
				{#each relatedRequests as relatedRequest (relatedRequest.publicId)}
					<li class="related-item">
						<DuplicateRequestCard
							duplicateRequest={relatedRequest}
							titleTag="h3"
							variant="tracking"
						/>
					</li>
				{/each}
			</ul>
		</details>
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

	.related-summary {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);
		cursor: pointer;
		list-style: none;
	}

	.related-summary::-webkit-details-marker {
		display: none;
	}

	.related-summary::marker {
		content: '';
	}

	.related-summary:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
		border-radius: var(--radius-sm);
	}

	.related-summary h2 {
		margin: 0;
		color: var(--heading-color);
		font-family: var(--font-montserrat);
		font-size: 18px;
	}

	.chevron {
		flex-shrink: 0;
		color: var(--secondary-color);
		transition: transform 150ms ease;
	}

	.related-details[open] .chevron {
		transform: rotate(90deg);
	}

	.related-list {
		list-style: none;
		padding: 0;
		margin: var(--spacing-md) 0 0;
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

	@media (prefers-reduced-motion: reduce) {
		.chevron {
			transition: none;
		}
	}
</style>
