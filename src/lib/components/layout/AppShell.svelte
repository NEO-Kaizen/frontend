<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount, tick, type Snippet } from 'svelte';

	import Icon from '$lib/components/Icon.svelte';
	import NotificationCenter from '$lib/components/NotificationCenter.svelte';

	import AppSidebar from './AppSidebar.svelte';

	interface Props {
		children: Snippet;
	}

	let { children }: Props = $props();

	const LOGIN_PATH = resolve('/(public)/login');

	// A tela de login é o único ponto sem a barra lateral: o formulário ocupa
	// toda a área de conteúdo.
	const showSidebar = $derived(page.url.pathname !== LOGIN_PATH);
	const currentUserId = $derived(page.data.user?.id ?? null);

	let isSidebarOpen = $state(false);
	let menuButton = $state<HTMLButtonElement | null>(null);
	let isMobileViewport = $state(false);

	onMount(() => {
		isMobileViewport = window.innerWidth <= 1024;
	});

	let isNotificationCenterOpen = $state(false);
	let lastUserId: string | null | undefined;
	let notificationTrigger = $state<HTMLElement | null>(null);

	function closeOverlays() {
		isSidebarOpen = false;
		isNotificationCenterOpen = false;
		notificationTrigger = null;
	}

	// Se a sessão mudar (login/logout/troca de usuário), fecha os overlays para
	// não manter o `inert` nem notificações de outro usuário na tela.
	$effect(() => {
		const userId = currentUserId;

		if (lastUserId !== undefined && userId !== lastUserId) {
			closeOverlays();
		}

		lastUserId = userId;
	});

	// A rota de login é a única sem sidebar. Se o usuário cair nela com o menu
	// mobile aberto, o estado precisa ser limpo para o conteúdo não ficar inerte.
	$effect(() => {
		if (!showSidebar) {
			closeOverlays();
		}
	});

	afterNavigate(closeOverlays);

	function toggleNotificationCenter() {
		if (isNotificationCenterOpen) {
			closeNotificationCenter();
			return;
		}

		notificationTrigger =
			document.getElementById('notification-bell') ??
			(document.activeElement instanceof HTMLElement ? document.activeElement : null);

		// No mobile o sino fica dentro do drawer. Fechar a sidebar evita que o
		// Centro fique atrás dela e do backdrop do drawer.
		isSidebarOpen = false;
		isNotificationCenterOpen = true;
	}

	function closeNotificationCenter({ restoreFocus = true }: { restoreFocus?: boolean } = {}) {
		if (!isNotificationCenterOpen) return;

		isNotificationCenterOpen = false;

		const trigger = notificationTrigger;
		notificationTrigger = null;

		if (!restoreFocus) return;

		void tick().then(() => {
			if (isMobileViewport) {
				menuButton?.focus();
				return;
			}

			trigger?.focus();
		});
	}

	function openSidebar() {
		isNotificationCenterOpen = false;
		isSidebarOpen = true;
	}

	function closeSidebar() {
		if (!isSidebarOpen) return;

		isSidebarOpen = false;
		void tick().then(() => menuButton?.focus());
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;

		if (isNotificationCenterOpen) {
			closeNotificationCenter();
			return;
		}

		closeSidebar();
	}

	function handleResize() {
		isMobileViewport = window.innerWidth <= 1024;

		if (window.innerWidth > 1024 && isSidebarOpen) {
			isSidebarOpen = false;
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} onresize={handleResize} />

<div class="app-shell" class:app-shell--no-sidebar={!showSidebar}>
	{#if showSidebar}
		<AppSidebar
			isOpen={isSidebarOpen}
			isInert={isNotificationCenterOpen && isMobileViewport}
			onClose={closeSidebar}
			{isNotificationCenterOpen}
			onToggleNotificationCenter={toggleNotificationCenter}
		/>
	{/if}

	{#if isNotificationCenterOpen}
		<NotificationCenter
			onClose={closeNotificationCenter}
			anchor={notificationTrigger}
			isModal={isMobileViewport}
		/>
	{/if}

	<div
		class="app-shell__main"
		inert={isSidebarOpen || (isNotificationCenterOpen && isMobileViewport)}
	>
		{#if showSidebar}
			<div class="app-shell__mobile-bar">
				<button
					class="app-shell__menu"
					type="button"
					aria-label="Abrir menu"
					aria-controls="app-sidebar"
					aria-expanded={isSidebarOpen}
					bind:this={menuButton}
					onclick={openSidebar}
				>
					<Icon iconName="menu" iconSize="md" />
				</button>
			</div>
		{/if}

		<div class="app-shell__content">
			{@render children()}
		</div>
	</div>
</div>

<style>
	.app-shell {
		display: flex;
		width: 100%;
		min-height: 100dvh;
	}

	.app-shell__main {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
	}

	.app-shell__content {
		display: flex;
		flex-direction: column;
		flex: 1;
	}

	/* A barra superior foi removida; no mobile permanece apenas o gatilho do
	   menu off-canvas, sem ocupar espaço no desktop. */
	.app-shell__mobile-bar {
		display: none;
	}

	.app-shell__menu {
		display: inline-flex;
		align-items: center;
		justify-content: center;

		width: 40px;
		height: 40px;
		flex-shrink: 0;

		border: none;
		border-radius: 100%;
		background: none;
		color: var(--text-color-secondary);

		cursor: pointer;
		transition: var(--transition-default);
	}

	.app-shell__menu:hover,
	.app-shell__menu:focus-visible {
		background-color: var(--tint);
		color: var(--primary-color);
	}

	.app-shell__menu:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	/* Reserva o espaço do trilho fixo da sidebar. A expansão por hover
	   sobrepõe o conteúdo sem deslocá-lo. */
	@media (hover: hover) and (pointer: fine) and (min-width: 1025px) {
		.app-shell:not(.app-shell--no-sidebar) {
			padding-left: var(--sidebar-width-compact);
		}
	}

	@media (max-width: 1024px) {
		.app-shell__mobile-bar {
			position: sticky;
			top: 0;
			z-index: 40;

			display: flex;
			align-items: center;

			min-height: var(--mobile-bar-height);
			padding: var(--spacing-xs) var(--spacing-md);

			background-color: var(--white);
			border-bottom: var(--border-default);
		}

		:global([data-theme='dark']) .app-shell__mobile-bar {
			background-color: var(--background-color);
		}
	}
</style>
