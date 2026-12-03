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
		<h2 id="related-requests-heading">Solicitações com características em comum</h2>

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
</style>
