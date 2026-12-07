<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { themeStyleVars } from '$lib/utils/theme';
	import { getThemeMode } from '$lib/states/theme.svelte';
	import { isIdleExemptRoute, sessionIdleState } from '$lib/states/session-idle.svelte';
	import AppShell from '$lib/components/layout/AppShell.svelte';
	import NavigationProgress from '$lib/components/layout/NavigationProgress.svelte';
	import SessionExpiryDialog from '$lib/components/layout/SessionExpiryDialog.svelte';
	import ToastHost from '$lib/components/layout/ToastHost.svelte';

	let { data, children } = $props();

	// O monitor só existe com sessão autenticada e fora das rotas de entrada:
	// páginas públicas e login não têm inatividade a acompanhar.
	const user = $derived(data.user);
	const session = $derived(user?.session ?? null);
	const shouldMonitorSession = $derived(
		Boolean(user && session && !isIdleExemptRoute(page.url.pathname))
	);

	$effect(() => {
		if (!shouldMonitorSession || !user || !session) return;

		const currentUser = user;
		const currentSession = session;

		// start/stop leem e escrevem o estado do monitor; sem untrack o efeito
		// passaria a depender do próprio estado que altera (loop de atualização).
		untrack(() => sessionIdleState.start(currentSession, currentUser.id));
		return () => untrack(() => sessionIdleState.stop());
	});

	// As duas paletas (light/dark) entram como custom properties no wrapper; o
	// CSS estático escolhe qual vale conforme o atributo data-theme no elemento
	// raiz. Como o Svelte 5 não interpola expressões dentro do bloco de estilos,
	// o tema é aplicado via atributo `style`.
	const themeVars = $derived(themeStyleVars(data.portalConfig.theme));

	// O favicon é um `<link>` — o CSS não consegue trocá-lo, então alternamos via
	// JS conforme o tema. Antes do mount usa a variante clara (igual ao SSR), o
	// que evita mismatch de hidratação; depois o tema real é aplicado.
	let mounted = $state(false);
	onMount(() => {
		mounted = true;
	});

	const faviconHref = $derived(
		mounted && getThemeMode() === 'dark'
			? data.portalConfig.assets.faviconDarkUrl
			: data.portalConfig.assets.faviconLightUrl
	);
</script>

<svelte:head>
	<link rel="icon" href={faviconHref} />
	<title>{data.portalConfig.platformName}</title>
</svelte:head>

<div
	class="app-root"
	data-session-status={sessionIdleState.status}
	inert={sessionIdleState.status === 'expired'}
	style={themeVars}
>
	<NavigationProgress />
	<AppShell>
		{@render children()}
	</AppShell>
	<ToastHost />
	{#if sessionIdleState.status === 'warning'}
		<SessionExpiryDialog />
	{/if}
</div>

<style>
	@import '../lib/styles/global.css';
</style>
