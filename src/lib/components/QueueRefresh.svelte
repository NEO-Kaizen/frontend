<script lang="ts">
	import Button from './Button.svelte';

	interface Props {
		busy?: boolean;
		pendingCount?: number;
		isApplying?: boolean;
		isProtected?: boolean;
		lastSyncedAt?: number | null;
		onrefresh?: () => void;
	}

	let {
		busy = false,
		pendingCount = 0,
		isApplying = false,
		isProtected = false,
		lastSyncedAt = null,
		onrefresh
	}: Props = $props();

	const hasPending = $derived(pendingCount > 0);
	const label = $derived(
		isApplying
			? 'Atualizando…'
			: hasPending
				? `Atualizar fila | ${pendingCount}`
				: lastSyncedAt
					? 'Fila atualizada'
					: 'Atualizar fila'
	);

	export function refresh(): void {
		if (busy || isApplying) return;
		onrefresh?.();
	}
</script>

<div class="queue-refresh">
	<Button variant="outline" disabled={busy} loading={isApplying} onclick={refresh}>
		{label}
	</Button>

	{#if hasPending && isProtected}
		<p class="queue-refresh__hint" role="status">
			Atualização automática pausada durante a interação.
		</p>
	{/if}
</div>

<style>
	.queue-refresh {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: var(--spacing-xs);
	}

	.queue-refresh__hint {
		margin: 0;
		max-width: 220px;
		text-align: right;
		font: var(--label);
		color: var(--gray);
	}

	@media (max-width: 640px) {
		.queue-refresh {
			align-items: stretch;
		}

		.queue-refresh__hint {
			max-width: none;
			text-align: left;
		}
	}
</style>
