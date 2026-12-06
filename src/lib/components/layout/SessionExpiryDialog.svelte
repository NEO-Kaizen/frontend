<script lang="ts">
	import { onMount } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import { sessionIdleState } from '$lib/states/session-idle.svelte';

	const uid = $props.id();

	let dialog = $state<HTMLElement | null>(null);
	let previouslyFocused: HTMLElement | null = null;
	let isContinuing = $state(false);
	let errorMessage = $state('');

	const remaining = $derived(sessionIdleState.remainingSeconds);
	// Degraus explícitos e conservadores: nunca anunciamos mais tempo do que o
	// restante real. A contagem visual continua em tempo real.
	const ANNOUNCEMENT_STEPS = [60, 30, 10, 5, 1] as const;
	const announcement = $derived(ANNOUNCEMENT_STEPS.find((step) => remaining >= step) ?? 1);

	const FOCUSABLE_SELECTOR =
		'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

	function getFocusableElements(): HTMLElement[] {
		if (!dialog) return [];
		return Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
			(element) => element.getClientRects().length > 0
		);
	}

	function handleKeydown(event: KeyboardEvent): void {
		if (event.key !== 'Tab' || !dialog) return;

		const focusable = getFocusableElements();
		const first = focusable[0];
		const last = focusable[focusable.length - 1];
		const active = document.activeElement;

		if (!first || !last || !dialog.contains(active) || active === dialog) {
			event.preventDefault();
			(event.shiftKey ? (last ?? dialog) : (first ?? dialog)).focus();
			return;
		}

		if (event.shiftKey && active === first) {
			event.preventDefault();
			last.focus();
		} else if (!event.shiftKey && active === last) {
			event.preventDefault();
			first.focus();
		}
	}

	async function handleContinue(): Promise<void> {
		if (isContinuing) return;

		isContinuing = true;
		errorMessage = '';

		try {
			const renewed = await sessionIdleState.continueSession();
			if (!renewed) {
				errorMessage = 'Não foi possível renovar a sessão. Tente novamente.';
			}
		} catch {
			errorMessage = 'Não foi possível renovar a sessão. Tente novamente.';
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

		// Modal, AppShell e outros handlers escutam `keydown` em bubble no
		// mesmo window, onde stopPropagation() não isola listeners irmãos.
		// Registramos em captura e usamos stopImmediatePropagation para que
		// Escape não feche nada abaixo deste alertdialog.
		const blockEscape = (event: KeyboardEvent): void => {
			if (event.key !== 'Escape') return;
			event.preventDefault();
			event.stopImmediatePropagation();
		};
		window.addEventListener('keydown', blockEscape, true);

		return () => {
			window.removeEventListener('keydown', blockEscape, true);
			previouslyFocused?.focus();
		};
	});

	$effect(() => {
		document.body.style.overflow = 'hidden';
		return () => {
			document.body.style.overflow = '';
		};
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
		<p class="sr-only" aria-live="polite" aria-atomic="true">
			Sua sessão vai expirar em {announcement} segundos.
		</p>
		{#if errorMessage}
			<p class="session-error" role="alert">{errorMessage}</p>
		{/if}
		<div class="session-actions">
			<Button variant="primary" loading={isContinuing} onclick={handleContinue}>
				Continuar sessão
			</Button>
			<Button variant="outline-neutral" onclick={() => void sessionIdleState.logoutNow()}>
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
		background-color: var(--overlay-backdrop);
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

	.session-error {
		color: var(--status-red);
		font: var(--label);
	}

	.session-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--spacing-sm);
		justify-content: flex-end;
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
