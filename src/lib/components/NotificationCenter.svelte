<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Icon from '$lib/components/Icon.svelte';
	import NotificationCard from '$lib/components/NotificationCard.svelte';
	import NotificationSkeleton from '$lib/components/NotificationSkeleton.svelte';
	import { resolveNotificationTarget } from '$lib/services/access.service';
	import { isConversationNotification } from '$lib/services/notification.service';
	import { notificationState } from '$lib/states/notification.svelte';
	import { notifyError } from '$lib/utils/feedback';
	import { trapFocus } from '$lib/utils/focus-trap';
	import type { NotificationItem } from '$lib/types/notification';
	import { onMount, tick } from 'svelte';

	interface Props {
		onClose: (options?: { restoreFocus?: boolean }) => void;
		anchor?: HTMLElement | null;
		isModal?: boolean;
	}

	let { onClose, anchor = null, isModal = false }: Props = $props();

	const POPOVER_GAP_PX = 12;
	const VIEWPORT_MARGIN_PX = 16;
	const POPOVER_MAX_HEIGHT_PX = 480;
	const POPOVER_MIN_HEIGHT_PX = 160;
	const POPOVER_WIDTH_PX = 380;

	const currentUser = $derived(page.data.user);

	let markingId = $state<string | null>(null);
	let isMarkingAll = $state(false);
	let panelElement = $state<HTMLDivElement | null>(null);
	let closeButton = $state<HTMLButtonElement | null>(null);
	let popoverStyle = $state<{ left: string; bottom: string; maxHeight: string } | null>(null);

	function updatePopoverPosition(): void {
		if (isModal || !anchor) {
			popoverStyle = null;
			return;
		}

		const anchorRect = anchor.getBoundingClientRect();
		const sidebar = anchor.closest<HTMLElement>('#app-sidebar');
		const sidebarRight = sidebar?.getBoundingClientRect().right ?? anchorRect.right;
		const left = Math.max(anchorRect.right, sidebarRight) + POPOVER_GAP_PX;
		const bottom = Math.max(VIEWPORT_MARGIN_PX, window.innerHeight - anchorRect.bottom);
		const maxHeight = Math.max(
			POPOVER_MIN_HEIGHT_PX,
			Math.min(POPOVER_MAX_HEIGHT_PX, Math.floor(anchorRect.bottom - VIEWPORT_MARGIN_PX))
		);
		const clampedLeft = Math.min(
			left,
			Math.max(VIEWPORT_MARGIN_PX, window.innerWidth - POPOVER_WIDTH_PX - VIEWPORT_MARGIN_PX)
		);

		popoverStyle = {
			left: `${clampedLeft}px`,
			bottom: `${bottom}px`,
			maxHeight: `${maxHeight}px`
		};
	}

	onMount(() => {
		updatePopoverPosition();
		void notificationState.loadCenter();
		void tick().then(() => closeButton?.focus());
	});

	$effect(() => {
		const currentAnchor = anchor;
		const modal = isModal;
		updatePopoverPosition();

		if (modal || !currentAnchor || typeof ResizeObserver === 'undefined') return;

		const sidebar = currentAnchor.closest<HTMLElement>('#app-sidebar');
		if (!sidebar) return;

		const observer = new ResizeObserver(() => updatePopoverPosition());
		observer.observe(sidebar);
		return () => observer.disconnect();
	});

	function handleResize(): void {
		updatePopoverPosition();
	}

	function handlePanelKeydown(event: KeyboardEvent): void {
		if (!isModal) return;
		trapFocus(event, panelElement);
	}

	function handleKeydown(event: KeyboardEvent): void {
		if (event.key === 'Escape') {
			onClose();
		}
	}

	function handleOutsidePointerDown(event: PointerEvent): void {
		if (isModal) return;

		const target = event.target as Node | null;
		if (!target) return;
		if (panelElement?.contains(target) || anchor?.contains(target)) return;

		onClose({ restoreFocus: false });
	}

	// Clique no card: marca como lida e navega para a solicitação. Sem
	// confirmação da API não navega — o contador passeia junto com o banco.
	async function handleSelect(notification: NotificationItem): Promise<void> {
		if (markingId !== null || isMarkingAll || !currentUser) return;

		markingId = notification.id;

		try {
			const result = await notificationState.markRead(notification.id);

			if (!result.ok) {
				notifyError(result.error.message);
				return;
			}

			onClose();

			// O destino já vem resolvido de `resolveNotificationTarget`
			// (access.service centraliza `resolve()` + regra de perfil).
			const tab = isConversationNotification(notification) ? 'conversa' : null;
			// eslint-disable-next-line svelte/no-navigation-without-resolve
			await goto(resolveNotificationTarget(currentUser, notification.payload.protocol, tab));
		} finally {
			markingId = null;
		}
	}

	async function handleMarkAll(): Promise<void> {
		if (isMarkingAll || markingId !== null) return;

		isMarkingAll = true;

		try {
			const result = await notificationState.markAllRead();

			if (!result.ok) {
				notifyError(result.error.message);
			}
		} finally {
			isMarkingAll = false;
		}
	}

	async function handleLoadMore(): Promise<void> {
		const result = await notificationState.loadMore();

		if (!result.ok) {
			notifyError(result.error.message);
		}
	}
</script>

<svelte:window
	onkeydown={handleKeydown}
	onresize={handleResize}
	onpointerdown={handleOutsidePointerDown}
/>

{#if isModal}
	<button
		type="button"
		class="center-backdrop"
		tabindex="-1"
		aria-label="Fechar centro de notificações"
		onclick={() => onClose()}
	></button>
{/if}

<div
	id="notification-center"
	class="notification-center"
	class:notification-center--modal={isModal}
	class:notification-center--popover={!isModal}
	role="dialog"
	aria-modal={isModal ? 'true' : undefined}
	aria-label="Centro de notificações"
	tabindex="-1"
	style:left={popoverStyle?.left}
	style:bottom={popoverStyle?.bottom}
	style:max-height={popoverStyle?.maxHeight}
	bind:this={panelElement}
	onkeydown={handlePanelKeydown}
>
	<header class="center-header">
		<h2 class="center-title">Notificações</h2>
		<div class="center-actions">
			<button
				type="button"
				class="mark-all-btn"
				disabled={isMarkingAll || notificationState.unreadCount === 0}
				aria-busy={isMarkingAll}
				onclick={handleMarkAll}
			>
				Marcar todas como lidas
			</button>
			<button
				type="button"
				class="close-btn"
				aria-label="Fechar centro de notificações"
				bind:this={closeButton}
				onclick={() => onClose()}
			>
				<Icon iconName="close" iconSize="sm" />
			</button>
		</div>
	</header>

	<div class="center-body">
		{#if notificationState.centerStatus === 'loading' || notificationState.centerStatus === 'idle'}
			<p class="sr-only" role="status" aria-live="polite">Carregando notificações…</p>
			<ul class="center-list" aria-hidden="true" data-testid="notification-list-skeleton">
				<NotificationSkeleton count={3} />
			</ul>
		{:else if notificationState.centerStatus === 'error'}
			<p class="center-feedback" role="alert">Não foi possível carregar as notificações.</p>
			<button type="button" class="retry-btn" onclick={() => notificationState.loadCenter()}>
				Tentar novamente
			</button>
		{:else if notificationState.items.length === 0}
			<p class="center-feedback" role="status">Nenhuma notificação por aqui.</p>
		{:else}
			<ul class="center-list">
				{#each notificationState.items as notification (notification.id)}
					<li>
						<NotificationCard
							{notification}
							isMarking={markingId === notification.id || isMarkingAll}
							onSelect={handleSelect}
						/>
					</li>
				{/each}
			</ul>

			{#if notificationState.isLoadingMore}
				<ul class="center-list" aria-hidden="true" data-testid="notification-list-more-skeleton">
					<NotificationSkeleton count={2} />
				</ul>
			{/if}

			{#if notificationState.nextCursor !== null}
				<button
					type="button"
					class="load-more-btn"
					disabled={notificationState.isLoadingMore}
					aria-busy={notificationState.isLoadingMore}
					onclick={handleLoadMore}
				>
					{notificationState.isLoadingMore ? 'Carregando…' : 'Carregar mais'}
				</button>
			{/if}
		{/if}
	</div>
</div>

<style>
	.center-backdrop {
		position: fixed;
		inset: 0;
		z-index: 70;
		background-color: var(--overlay-backdrop);
		border: none;
		padding: 0;
		cursor: default;
		animation: center-backdrop-in var(--motion-duration) var(--motion-easing);
	}

	.notification-center {
		position: fixed;
		z-index: 71;
		display: flex;
		flex-direction: column;
		width: min(380px, calc(100vw - 48px));
		border: var(--border-default);
		border-radius: var(--radius-md);
		background-color: var(--white);
		box-shadow: var(--regular-shadow);
		overflow: hidden;
	}

	.notification-center--modal {
		left: 0;
		right: 0;
		bottom: 0;
		margin-inline: auto;
		width: min(100vw, 560px);
		max-height: min(85dvh, 640px);
		border-bottom: none;
		border-radius: var(--radius-xl) var(--radius-xl) 0 0;
		padding-bottom: env(safe-area-inset-bottom, 0px);
		animation: center-sheet-in var(--motion-duration) var(--motion-easing);
	}

	.center-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--spacing-sm);
		padding: var(--spacing-sm) var(--spacing-md);
		border-bottom: var(--border-default);
	}

	.center-title {
		margin: 0;
		font: var(--h1);
		font-size: 16px;
	}

	.center-actions {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);
	}

	.mark-all-btn {
		border: none;
		background: none;
		padding: 0;
		font: var(--paragrafo);
		font-size: 13px;
		color: var(--primary-color);
		cursor: pointer;
		text-decoration: underline;
		text-underline-offset: 2px;
	}

	.mark-all-btn:disabled {
		cursor: not-allowed;
		opacity: 0.5;
		text-decoration: none;
	}

	.close-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		border: var(--border-default);
		border-radius: 100%;
		background-color: transparent;
		color: var(--primary-color);
		cursor: pointer;
		transition: background-color var(--motion-duration) var(--motion-easing);
	}

	.close-btn:hover,
	.close-btn:focus-visible {
		background-color: var(--tint);
	}

	.center-body {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		min-height: 0;
		padding: var(--spacing-sm) var(--spacing-md);
		overflow-y: auto;
		overscroll-behavior: contain;
	}

	.center-feedback {
		margin: var(--spacing-md) 0;
		font: var(--paragrafo);
		color: var(--gray);
		text-align: center;
	}

	.retry-btn,
	.load-more-btn {
		align-self: center;
		border: var(--border-default);
		border-radius: var(--radius-md);
		background-color: transparent;
		color: var(--primary-color);
		font: var(--paragrafo);
		font-size: 13px;
		padding: var(--spacing-sm) var(--spacing-md);
		cursor: pointer;
		transition: background-color var(--motion-duration) var(--motion-easing);
	}

	.retry-btn:hover:not(:disabled),
	.retry-btn:focus-visible,
	.load-more-btn:hover:not(:disabled),
	.load-more-btn:focus-visible {
		background-color: var(--tint);
	}

	.retry-btn:disabled,
	.load-more-btn:disabled {
		cursor: wait;
		opacity: 0.7;
	}

	@keyframes center-backdrop-in {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}

	@keyframes center-sheet-in {
		from {
			opacity: 0;
			transform: translateY(24px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.center-backdrop,
		.notification-center--modal {
			animation: none;
		}

		.close-btn,
		.retry-btn,
		.load-more-btn {
			transition: none;
		}
	}

	.center-list {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
