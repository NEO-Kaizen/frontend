<script lang="ts">
	import type { DuplicateAlertItem } from '$lib/types/duplicate';
	import DuplicateAlertIntro from './DuplicateAlertIntro.svelte';
	import DuplicateAlertItems from './DuplicateAlertItems.svelte';

	interface Props {
		duplicateRequests: DuplicateAlertItem[];
	}

	let { duplicateRequests }: Props = $props();

	const instanceId = $props.id();
</script>

<section class="duplicate-alert" aria-labelledby={`${instanceId}-title`}>
	<DuplicateAlertIntro variant="inline" idPrefix={instanceId} />

	<DuplicateAlertItems {duplicateRequests} />
</section>

<style>
	.duplicate-alert {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
		margin-top: var(--spacing-md);
		padding: var(--spacing-md);
		border: 1px solid var(--status-yellow);
		border-radius: var(--radius-sm);
		background-color: var(--status-yellow-bg);
	}
</style>
