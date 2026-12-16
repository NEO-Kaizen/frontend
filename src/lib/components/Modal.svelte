<script lang="ts">
	import { onMount } from 'svelte';
	import { fade, fly } from 'svelte/transition';
	import { cubicIn, cubicInOut, cubicOut } from 'svelte/easing';
	import Icon from './Icon.svelte';
	import type { Snippet } from 'svelte';

	interface Props {
		title: string;
		onclose: () => void;
		size?: 'sm' | 'lg' | 'default' | 'large';
		describedBy?: string;
		trapFocus?: boolean;
		children: Snippet;
	}

	let { title, onclose, children, size = 'sm', describedBy, trapFocus = false }: Props = $props();
	const resolvedSize = $derived(size === 'large' ? 'lg' : size === 'default' ? 'sm' : size);

	const uid = $props.id();

	let shellElement = $state<HTMLElement | null>(null);
	let previouslyFocused = $state<HTMLElement | null>(null);

	const prefersReducedMotion =
		typeof window !== 'undefined' &&
		typeof window.matchMedia === 'function' &&
		window.matchMedia('(prefers-reduced-motion: reduce)').matches;

	const FOCUSABLE_SELECTOR =
		'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

	function getFocusableElements(): HTMLElement[] {
		if (!shellElement) return [];
		return Array.from(shellElement.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
			(element) => element.getClientRects().length > 0
		);
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.preventDefault();
			onclose();
			return;
		}

		if (!trapFocus || event.key !== 'Tab') return;

		const focusable = getFocusableElements();
		if (focusable.length === 0) {
			event.preventDefault();
			shellElement?.focus();
			return;
		}

		const first = focusable[0];
		const last = focusable[focusable.length - 1];
		const active = document.activeElement;

		if (!shellElement?.contains(active) || active === shellElement) {
			event.preventDefault();
			(event.shiftKey ? last : first).focus();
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

	onMount(() => {
		previouslyFocused = document.activeElement as HTMLElement;
		const initialFocus = shellElement?.querySelector<HTMLElement>('[data-autofocus]');
		(initialFocus ?? shellElement)?.focus();
	});

	$effect(() => {
		document.body.style.overflow = 'hidden';
		return () => {
			document.body.style.overflow = '';
			// Só restaura o foco anterior se ele não tiver sido movido
			// intencionalmente para fora do modal (ex.: foco no primeiro
			// campo inválido após 409/422 da triagem, aplicado enquanto o
			// outro da transição ainda roda). Foco dentro do shell ou no
			// body = fechamento comum → restaura como antes.
			const active = document.activeElement;
			const movedOutside =
				active !== null && active !== document.body && !shellElement?.contains(active);
			if (!movedOutside) previouslyFocused?.focus();
		};
	});
</script>

<svelte:window onkeydown={handleKeydown} />

<div
	class="modal-overlay"
	role="presentation"
	tabindex="-1"
	onclick={onclose}
	in:fade={{ duration: prefersReducedMotion ? 0 : 240, easing: cubicOut }}
	out:fade={{ duration: prefersReducedMotion ? 0 : 320, easing: cubicIn }}
>
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<div
		bind:this={shellElement}
		class="modal-shell"
		class:lg={resolvedSize === 'lg'}
		role="dialog"
		aria-modal="true"
		tabindex="-1"
		aria-labelledby={`modal-title-${uid}`}
		aria-describedby={describedBy}
		onclick={(event) => event.stopPropagation()}
		in:fly={{
			y: prefersReducedMotion ? 0 : 12,
			duration: prefersReducedMotion ? 0 : 280,
			easing: cubicOut,
			opacity: 0
		}}
		out:fly={{
			y: prefersReducedMotion ? 0 : 10,
			duration: prefersReducedMotion ? 0 : 340,
			easing: cubicInOut,
			opacity: 0
		}}
	>
		<header class="modal-header">
			<h3 id={`modal-title-${uid}`}>{title}</h3>
			<button type="button" class="modal-close" onclick={onclose} aria-label="Fechar">
				<Icon iconName="close" iconSize="md" />
			</button>
		</header>

		<div class="modal-body">
			{@render children()}
		</div>
	</div>
</div>

<style>
	.modal-overlay {
		position: fixed;
		inset: 0;
		z-index: 70; /* > QuickActions 40 e FloatingPrioritizationPanel 60 — modal sempre acima */
		display: flex;
		align-items: center;
		justify-content: center;
		padding: var(--spacing-md);
		background-color: var(--overlay-backdrop);
	}

	.modal-shell {
		width: 100%;
		max-width: 480px;
		max-height: calc(100dvh - var(--spacing-xl));
		display: flex;
		flex-direction: column;
		overflow: hidden;
		background-color: var(--white);
		border-radius: var(--radius-md);
		box-shadow: var(--regular-shadow);
	}

	.modal-shell.lg {
		max-width: min(720px, 92vw);
		max-height: 80dvh;
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}

	.modal-shell.lg .modal-body {
		overflow-y: auto;
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
	}

	.modal-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--spacing-md);
		padding: var(--spacing-md) var(--spacing-lg);
		border-bottom: var(--border-default);
		flex-shrink: 0;
	}

	.modal-header h3 {
		margin: 0;
		font: var(--h3);
		color: var(--heading-color);
	}

	.modal-close {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: var(--spacing-sm);
		border: none;
		background: none;
		color: var(--gray);
		border-radius: var(--radius-sm);
		cursor: pointer;
		transition: var(--transition-default);
	}

	.modal-close:hover {
		color: var(--primary-color);
	}

	.modal-close:focus-visible {
		outline: 1px solid var(--secondary-color);
		outline-offset: 1px;
	}

	.modal-body {
		padding: var(--spacing-lg);
		overflow-y: auto;
		min-height: 0;
	}
</style>
