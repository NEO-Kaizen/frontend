<script lang="ts">
	import { onMount } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import { sessionIdleState } from '$lib/states/session-idle.svelte';

	const uid = $props.id();

	let dialog = $state<HTMLElement | null>(null);
	let previouslyFocused: HTMLElement | null = null;
	let isContinuing = $state(false);

	const remaining = $derived(sessionIdleState.remainingSeconds);
	// Leitores de tela recebem o aviso em degraus largos; a contagem visual
	// continua em tempo real.
	const announcement = $derived(Math.ceil(remaining / 10) * 10);

	const FOCUSABLE_SELECTOR =
		'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

	function handleKeydown(event: KeyboardEvent): void {
		if (event.key !== 'Tab' || !dialog) return;

		const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
		const first = focusable[0];
		const last = focusable[focusable.length - 1];

		if (!first || !last) {
			event.preventDefault();
			dialog.focus();
			return;
		}

		if (event.shiftKey && document.activeElement === first) {
			event.preventDefault();
			last.focus();
		} else if (!event.shiftKey && document.activeElement === last) {
			event.preventDefault();
			first.focus();
		}
	}

	async function handleContinue(): Promise<void> {
		if (isContinuing) return;
		isContinuing = true;
		try {
			await sessionIdleState.continueSession();
		} finally {
			isContinuing = false;
		}
	}

	function attachDialog(node: HTMLElement): () => void {
		dialog = node;
		return () => {
			dialog = null;
		};
	}

	onMount(() => {
		previouslyFocused = document.activeElement as HTMLElement | null;
		dialog?.querySelector<HTMLElement>('button')?.focus();

		return () => previouslyFocused?.focus();
	});
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="session-overlay" role="presentation">
	<div
		{@attach attachDialog}
		class="session-dialog"
		role="alertdialog"
		aria-modal="true"
		aria-labelledby={`session-title-${uid}`}
		aria-describedby={`session-description-${uid}`}
		tabindex="-1"
	>
		<h2 id={`session-title-${uid}`}>Sua sessão vai expirar</h2>
		<p id={`session-description-${uid}`}>
			Sua sessão vai expirar por inatividade em {remaining}
			{remaining === 1 ? 'segundo' : 'segundos'}.
		</p>
		<p class="visually-hidden" aria-live="polite" aria-atomic="true">
			Sua sessão vai expirar em {announcement} segundos.
		</p>
		<div class="session-actions">
			<Button variant="primary" loading={isContinuing} onclick={handleContinue}>
				Continuar sessão
			</Button>
			<Button variant="outline-neutral" onclick={() => sessionIdleState.logoutNow()}>
				Sair agora
			</Button>
		</div>
	</div>
</div>

<style>
	.session-overlay {
		position: fixed;
		inset: 0;
		z-index: 80;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: var(--spacing-md);
		background-color: rgba(15, 26, 42, 0.55);
	}

	.session-dialog {
		width: 100%;
		max-width: 480px;
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
		padding: var(--spacing-lg);
		background-color: var(--white);
		border-radius: var(--radius-md);
		box-shadow: var(--regular-shadow);
		animation: session-appear 240ms ease-out;
	}

	.session-dialog h2 {
		margin: 0;
		font: var(--h3);
		color: var(--heading-color);
	}

	.session-dialog p {
		margin: 0;
		color: var(--text-color-primary);
	}

	.session-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--spacing-sm);
		justify-content: flex-end;
	}

	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}

	@keyframes session-appear {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.session-dialog {
			animation: none;
		}
	}
</style>
