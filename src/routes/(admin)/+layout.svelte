<script lang="ts">
	import { page } from '$app/state';

	import Footer from '$lib/components/layout/Footer.svelte';

	let { children } = $props();

	// Home administrativa usa o footer completo (todos os perfis internos);
	// as demais páginas do admin mantêm o footer compacto.
	const footerVariant = $derived(page.route.id === '/(admin)/home' ? 'full' : 'compact');
</script>

{@render children()}

<Footer variant={footerVariant} />
