<script lang="ts">
	import DuplicateRequestCard from '$lib/components/DuplicateRequestCard.svelte';
	import type { DuplicateAlertItem } from '$lib/types/duplicate';

	interface Props {
		duplicateRequests: DuplicateAlertItem[];
	}

	let { duplicateRequests }: Props = $props();
</script>

<ul class="duplicate-items" aria-label="Solicitações encontradas" role="list">
	{#each duplicateRequests as duplicateRequest (duplicateRequest.publicId)}
		<li class="duplicate-item">
			<DuplicateRequestCard {duplicateRequest} />
		</li>
	{/each}
</ul>

<style>
	.duplicate-items {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.duplicate-item {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
		padding: var(--spacing-md);
		border: var(--border-default);
		border-radius: var(--radius-sm);
		background-color: var(--background-color);
	}
</style>
