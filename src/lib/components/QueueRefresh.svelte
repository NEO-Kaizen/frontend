<script lang="ts">
	import Button from './Button.svelte';

	interface Props {
		busy?: boolean;
		pendingCount?: number;
		isApplying?: boolean;
		isProtected?: boolean;
		lastSyncedAt?: number | null;
		error?: string | null;
		onrefresh?: () => void;
	}

	let {
		busy = false,
		pendingCount = 0,
		isApplying = false,
		isProtected = false,
		lastSyncedAt = null,
		error = null,
		onrefresh
	}: Props = $props();

	const id = $props.id();
	const hintId = `${id}-hint`;
	const errorId = `${id}-error`;
	const hasPending = $derived(pendingCount > 0);
	const hasError = $derived(typeof error === 'string' && error.length > 0);
	const label = $derived(
		isApplying
			? 'Atualizando…'
			: hasPending
				? `Atualizar fila | ${pendingCount}`
				: hasError
					? 'Atualização indisponível'
					: lastSyncedAt
						? 'Fila atualizada'
						: 'Atualizar fila'
	);
	const accessibleName = $derived(
		hasPending && !isApplying
			? `Atualizar fila (${pendingCount} ${pendingCount === 1 ? 'pendência' : 'pendências'})`
			: undefined
	);

	export function refresh(): void {
		if (busy || isApplying) return;
		onrefresh?.();
	}
</script>

<div class="queue-refresh">
	<Button
		variant="outline"
		disabled={busy}
		loading={isApplying}
		aria-label={accessibleName}
		aria-describedby={hasError ? errorId : hasPending && isProtected ? hintId : undefined}
		onclick={refresh}
	>
		{label}
	</Button>

	{#if hasError}
		<p class="queue-refresh__error" id={errorId} role="alert">
			{error}
		</p>
	{:else if hasPending && isProtected}
		<p class="queue-refresh__hint" id={hintId} role="status">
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

	.queue-refresh__hint,
	.queue-refresh__error {
		margin: 0;
		max-width: 220px;
		text-align: right;
		font: var(--label);
		color: var(--gray);
	}

	.queue-refresh__error {
		color: var(--status-error);
	}

	@media (max-width: 640px) {
		.queue-refresh {
			align-items: stretch;
		}

		.queue-refresh__hint,
		.queue-refresh__error {
			max-width: none;
			text-align: left;
		}
	}
</style>
