<!-- Lista de Anexos com visualizar/baixar por arquivo e "Baixar todos" em ZIP
     (RF09). Compartilhada pelo detalhe interno e pelo acompanhamento. -->
<script lang="ts">
	import Button from './Button.svelte';
	import Icon from './Icon.svelte';
	import { buildAttachmentViewUrl } from '$lib/api/attachment.api';
	import { downloadAttachment, downloadAttachmentsArchive } from '$lib/services/attachment.service';
	import type { AttachmentListItem } from '$lib/types/attachment';
	import { formatBytes, startDownload } from '$lib/utils/download';
	import { notifyError } from '$lib/utils/feedback';

	interface Props {
		protocol: string;
		attachments: AttachmentListItem[];
	}

	let { protocol, attachments }: Props = $props();

	let isDownloadingArchive = $state(false);
	let downloadingKey = $state<string | null>(null);

	const canDownloadAny = $derived(
		attachments.some((attachment) => attachment.canDownload && attachment.downloadUrl)
	);

	async function handleDownloadAll(): Promise<void> {
		if (isDownloadingArchive) return;
		isDownloadingArchive = true;
		const result = await downloadAttachmentsArchive(protocol);
		isDownloadingArchive = false;

		if (!result.ok) {
			notifyError(result.error.message);
			return;
		}
		startDownload(result.data.blob, result.data.filename);
	}

	async function handleDownload(attachment: AttachmentListItem): Promise<void> {
		if (!attachment.downloadUrl || downloadingKey !== null) return;
		downloadingKey = attachment.key;
		const result = await downloadAttachment(attachment.downloadUrl, attachment.fileName);
		downloadingKey = null;

		if (!result.ok) {
			notifyError(result.error.message);
			return;
		}
		startDownload(result.data.blob, result.data.filename);
	}
</script>

{#if attachments.length === 0}
	<p class="fallback-text">Nenhum anexo enviado — ---</p>
{:else}
	<div class="attachments">
		{#if canDownloadAny}
			<div class="toolbar">
				<Button
					variant="outline"
					loading={isDownloadingArchive}
					onclick={handleDownloadAll}
					aria-label="Baixar todos os anexos da solicitação {protocol} em um arquivo ZIP"
				>
					<Icon iconName="download" iconSize="sm" />
					Baixar todos (.zip)
				</Button>
			</div>
		{/if}

		<!-- eslint-disable svelte/no-navigation-without-resolve -- links de anexo usam URL dinâmica do backend, não rotas do app -->
		<ul class="attachments-list">
			{#each attachments as attachment (attachment.key)}
				<li class="attachment-item">
					<Icon iconName="description" iconSize="sm" />
					<span class="attachment-info">
						<span class="attachment-name">{attachment.fileName}</span>
						<span class="attachment-meta"
							>{attachment.mimeType} • {formatBytes(attachment.sizeBytes)}</span
						>
					</span>
					{#if attachment.canDownload && attachment.downloadUrl}
						<span class="attachment-actions">
							<a
								href={buildAttachmentViewUrl(attachment.downloadUrl)}
								target="_blank"
								rel="external noopener noreferrer"
								class="attachment-link"
								aria-label="Visualizar {attachment.fileName} em nova aba"
							>
								Visualizar
							</a>
							<button
								type="button"
								class="attachment-link"
								disabled={downloadingKey !== null}
								aria-busy={downloadingKey === attachment.key}
								aria-label="Baixar {attachment.fileName}"
								onclick={() => handleDownload(attachment)}
							>
								{downloadingKey === attachment.key ? 'Baixando…' : 'Baixar'}
							</button>
						</span>
					{:else}
						<button
							type="button"
							class="attachment-link disabled"
							disabled
							title="Download indisponível"
							aria-disabled="true"
						>
							Download indisponível
						</button>
					{/if}
				</li>
			{/each}
		</ul>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	</div>
{/if}

<style>
	.attachments {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
	}

	.toolbar {
		display: flex;
		justify-content: flex-end;
	}

	.attachments-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: row;
		flex-wrap: wrap;
		gap: 12px;
	}

	.attachment-item {
		display: inline-flex;
		align-items: center;
		gap: 12px;
		padding: 10px 12px;
		background: var(--surface);
		border: 1px solid var(--border-color);
		border-radius: var(--radius-sm);
		flex: 0 0 auto;
		max-width: 100%;
		color: var(--gray);
	}

	.attachment-info {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.attachment-name {
		font-family: var(--font-inter);
		font-size: 14px;
		font-weight: 600;
		color: var(--black);
		overflow-wrap: anywhere;
	}

	.attachment-meta {
		font-family: var(--font-inter);
		font-size: 12px;
		color: var(--gray);
	}

	.attachment-actions {
		display: inline-flex;
		align-items: center;
		gap: 12px;
	}

	.attachment-link {
		font-family: var(--font-inter);
		font-size: 13px;
		font-weight: 600;
		color: var(--secondary-color);
		text-decoration: none;
		background: none;
		border: none;
		cursor: pointer;
		padding: 0;
	}

	.attachment-link:hover:not(:disabled) {
		text-decoration: underline;
	}

	.attachment-link:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.attachment-link:disabled {
		cursor: progress;
	}

	.attachment-link.disabled {
		color: var(--gray);
		cursor: not-allowed;
		text-decoration: none;
		opacity: 0.7;
	}

	.fallback-text {
		margin: 0;
		font-family: var(--font-inter);
		font-size: 14px;
		color: var(--gray);
	}
</style>
