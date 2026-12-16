<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import { isConversationNotification } from '$lib/services/notification.service';
	import { conversationPresence } from '$lib/states/conversation-presence.svelte';
	import { notificationState } from '$lib/states/notification.svelte';
	import { notifyInfo } from '$lib/utils/feedback';
	import { onDestroy, untrack } from 'svelte';

	interface Props {
		userId: string | null;
		isCenterOpen?: boolean;
		onToggle?: () => void;
	}

	let { userId, isCenterOpen = false, onToggle }: Props = $props();

	// Cada chegada é tratada uma única vez. Sem isso, mudar a presença da
	// Conversa reexecuta o efeito e repete um toast antigo que já foi suprimido.
	let handledArrivalId = '';

	// O estado do Centro fica no AppShell; o sino apenas aciona o toggle.
	// Em erro, o clique também tenta recuperar o canal e o contador do banco.
	function handleClick(): void {
		if (notificationState.status === 'error') {
			void notificationState.refresh();
		}

		onToggle?.();
	}

	$effect(() => {
		const id = userId;

		untrack(() => {
			void notificationState.initialize(id);
		});
	});

	onDestroy(() => {
		notificationState.disconnect();
	});

	// Chegada via SSE: o state sinaliza em `lastArrived` e o sino toca o
	// toast (o state nunca importa feedback — `states → services e types`).
	$effect(() => {
		const arrived = notificationState.lastArrived;

		if (!arrived || arrived.id === handledArrivalId) return;

		handledArrivalId = arrived.id;

		const { protocol, title } = arrived.payload;
		const suppressConversationToast =
			isConversationNotification(arrived) && conversationPresence.isOpenAndVisible(protocol);

		if (suppressConversationToast) return;

		untrack(() => {
			notifyInfo(`Nova notificação: ${protocol} — ${title}`);
		});
	});

	const isLoading = $derived(
		notificationState.status === 'idle' || notificationState.status === 'loading'
	);
	const isError = $derived(notificationState.status === 'error');
	const unreadCount = $derived(notificationState.unreadCount);
	const hasUnread = $derived(unreadCount > 0);
	const displayCount = $derived(unreadCount > 99 ? '99+' : String(unreadCount));

	const ariaLabel = $derived.by(() => {
		if (isLoading) return 'Carregando notificações';
		if (isError) return 'Notificações indisponíveis. Ativar para tentar novamente';
		if (hasUnread) {
			return unreadCount === 1
				? 'Notificações: 1 não lida. Ativar para abrir'
				: `Notificações: ${unreadCount} não lidas. Ativar para abrir`;
		}
		return 'Notificações: nenhuma não lida. Ativar para abrir';
	});
</script>

<button
	type="button"
	id="notification-bell"
	class="notification-bell"
	aria-label={ariaLabel}
	aria-busy={isLoading}
	aria-haspopup="dialog"
	aria-expanded={isCenterOpen}
	aria-controls={isCenterOpen ? 'notification-center' : undefined}
	title={isError ? 'Não foi possível carregar as notificações' : 'Notificações'}
	onclick={handleClick}
>
	<Icon iconName="notifications" />
	{#if isLoading}
		<span
			class="badge-skeleton neo-skeleton-pulse"
			data-testid="notification-badge-skeleton"
			aria-hidden="true"
		></span>
	{:else if isError}
		<span class="badge-error" data-testid="notification-badge-error" aria-hidden="true">!</span>
	{:else if hasUnread}
		<span class="badge" data-testid="notification-badge" role="status" aria-live="polite"
			>{displayCount}</span
		>
	{/if}
</button>

<style>
	.notification-bell {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 40px;
		height: 40px;
		border: var(--border-default);
		border-radius: 100%;
		background-color: transparent;
		color: var(--primary-color);
		cursor: pointer;
		transition: background-color var(--motion-duration) var(--motion-easing);
	}

	.notification-bell:hover,
	.notification-bell:focus-visible {
		background-color: var(--tint);
	}

	.badge-skeleton {
		position: absolute;
		top: -4px;
		right: -4px;
		width: var(--notification-badge-skeleton-width);
		height: var(--notification-badge-skeleton-height);
		border-radius: 999px;
		background-color: var(--white-gray);
	}

	@media (prefers-reduced-motion: reduce) {
		.notification-bell {
			transition: none;
		}
	}

	.badge {
		position: absolute;
		top: -4px;
		right: -4px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 20px;
		height: 20px;
		padding: 0 5px;
		border-radius: 999px;
		background-color: var(--status-red);
		color: var(--on-dark);
		font-size: 12px;
		font-weight: 600;
		line-height: 1;
	}

	.badge-error {
		position: absolute;
		top: -4px;
		right: -4px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 20px;
		height: 20px;
		border-radius: 100%;
		background-color: var(--status-red);
		color: var(--on-dark);
		font-size: 12px;
		font-weight: 700;
		line-height: 1;
	}
</style>
