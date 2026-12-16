<script lang="ts">
	import { page } from '$app/state';

	import Footer from '$lib/components/layout/Footer.svelte';
	import { getHomeRedirect } from '$lib/services/access.service';

	let { children } = $props();

	// Home real do perfil interno (primeiro destino após login/redirecionamento).
	// Assim cada perfil recebe o rodapé completo na sua própria home.
	const footerVariant = $derived(
		page.route.id === getHomeRedirect(page.data.user) ? 'full' : 'compact'
	);
</script>

{@render children()}

<Footer variant={footerVariant} />
