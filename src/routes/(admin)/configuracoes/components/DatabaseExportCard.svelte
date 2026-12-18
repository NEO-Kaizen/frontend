<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import { exportDatabaseSchema } from '$lib/services/database-schema.service';
	import { startDownload } from '$lib/utils/download';
	import { notifyError } from '$lib/utils/feedback';
	import { toastState } from '$lib/states/toast.svelte';
	import SettingsCard from './SettingsCard.svelte';

	let loading = $state(false);

	async function handleExport(): Promise<void> {
		if (loading) return;
		loading = true;
		try {
			const result = await exportDatabaseSchema();
			if (!result.ok) {
				notifyError(result.error.message);
				return;
			}

			startDownload(result.data.blob, result.data.filename);
			toastState.add('O download do schema do banco foi iniciado.', 'success');
		} finally {
			loading = false;
		}
	}
</script>

<SettingsCard
	iconName="download"
	title="Exportação do banco de dados"
	description="Gere e baixe um arquivo SQL contendo a estrutura do banco de dados."
>
	{#snippet actions()}
		<Button {loading} disabled={loading} onclick={handleExport}>Exportar schema (.sql)</Button>
	{/snippet}
</SettingsCard>
