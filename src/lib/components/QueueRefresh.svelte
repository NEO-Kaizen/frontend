<script lang="ts">
	import { invalidate } from '$app/navigation';
	import Button from './Button.svelte';
	import { notifyError } from '$lib/utils/feedback';

	let { busy, refreshing = $bindable(false) }: { busy: boolean; refreshing?: boolean } = $props();
	export async function refresh() {
		if (busy || refreshing) return;
		refreshing = true;
		try {
			await invalidate('app:queue-metrics');
		} catch {
			notifyError('Não foi possível atualizar a fila.');
		} finally {
			refreshing = false;
		}
	}
</script>

<Button variant="outline" disabled={busy} loading={refreshing} onclick={refresh}>
	{refreshing ? 'Atualizando…' : 'Atualizar fila'}
</Button>
