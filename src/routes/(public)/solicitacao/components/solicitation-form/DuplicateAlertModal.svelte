<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import type { DuplicateAlertItem } from '$lib/types/duplicate';
	import DuplicateAlertIntro from './DuplicateAlertIntro.svelte';
	import DuplicateAlertItems from './DuplicateAlertItems.svelte';

	interface Props {
		duplicateRequests: DuplicateAlertItem[];
		onreview: () => void;
		oncontinue: () => void;
	}

	let { duplicateRequests, onreview, oncontinue }: Props = $props();

	const instanceId = $props.id();
</script>

<Modal
	title="Possível duplicidade"
	onclose={onreview}
	size="lg"
	describedBy={`${instanceId}-description`}
	trapFocus
>
	<div class="duplicate-dialog">
		<DuplicateAlertIntro variant="modal" idPrefix={instanceId} />

		<DuplicateAlertItems {duplicateRequests} />

		<div class="dialog-actions">
			<Button variant="outline" onclick={oncontinue}>Criar mesmo assim</Button>
			<Button variant="primary" onclick={onreview} data-autofocus>Revisar minha solicitação</Button>
		</div>
	</div>
</Modal>

<style>
	.duplicate-dialog {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
	}

	.dialog-actions {
		display: flex;
		justify-content: flex-end;
		flex-wrap: wrap;
		gap: var(--spacing-sm);
		padding-top: var(--spacing-sm);
	}
</style>
