<!-- Ações por solicitação nas tabelas de solicitações (RF09: Baixar anexos).
     Usado em /acompanhar, /fila (Fila Centralizada) e /home (Portal). -->
<script lang="ts">
	import { page } from '$app/state';
	import RowActionsMenu, { type RowAction } from './RowActionsMenu.svelte';
	import { downloadAttachmentsArchive } from '$lib/services/attachment.service';
	import { startDownload } from '$lib/utils/download';
	import { notifyError } from '$lib/utils/feedback';
	import { hasAny } from '$lib/utils/permission-checks';

	interface Props {
		protocol: string;
	}

	let { protocol }: Props = $props();

	// Espelha o gate do backend (`request:track` ou `request:read`); a Posse e a
	// Custódia da linha continuam decididas no servidor (404 uniforme → Toast).
	// Na consulta anônima por e-mail (/acompanhar) não há sessão: a ação aparece
	// desabilitada com o motivo, em vez de falhar com 401.
	const user = $derived(page.data.user);
	const disabledHint = $derived(
		!user
			? 'Entre com sua conta para baixar os anexos.'
			: !hasAny(['request:track', 'request:read'], user)
				? 'Seu perfil não permite baixar anexos.'
				: undefined
	);

	let isDownloading = $state(false);

	async function handleDownloadAttachments(): Promise<void> {
		if (isDownloading) return;
		isDownloading = true;
		const result = await downloadAttachmentsArchive(protocol);
		isDownloading = false;

		if (!result.ok) {
			notifyError(result.error.message);
			return;
		}
		startDownload(result.data.blob, result.data.filename);
	}

	const actions = $derived<RowAction[]>([
		{
			key: 'download-attachments',
			label: 'Baixar anexos',
			icon: 'download',
			disabled: disabledHint !== undefined,
			hint: disabledHint,
			onselect: () => void handleDownloadAttachments()
		}
	]);
</script>

<RowActionsMenu label="Ações da solicitação {protocol}" {actions} busy={isDownloading} />
