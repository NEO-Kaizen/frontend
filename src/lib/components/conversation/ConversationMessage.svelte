<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import {
		describeReceipt,
		formatConversationBytes,
		isDeletedMessage,
		isSystemMessage
	} from '$lib/services/conversation.service';
	import type {
		ConversationAttachment,
		ConversationMessage,
		ConversationReceipt,
		ConversationReference
	} from '$lib/types/conversation';
	import { resolveApiAssetUrl } from '$lib/utils/api-assets';
	import { parseConversationContent } from '$lib/utils/conversation-reference-content';
	import { formatDateTime } from '$lib/utils/dates';
	import { getInitials } from '$lib/utils/user';

	interface Props {
		message: ConversationMessage;
		receipt?: ConversationReceipt | null;
		showReceipt?: boolean;
		currentUserId?: string;
		readOnly?: boolean;
		canEdit?: boolean;
		canDelete?: boolean;
		moderate?: boolean;
		onEdit?: (message: ConversationMessage) => void;
		onDelete?: (message: ConversationMessage) => void;
		onReferenceClick?: (reference: ConversationReference) => void;
		onAttachmentClick?: (attachment: ConversationAttachment) => void;
	}

	let {
		message,
		receipt = null,
		showReceipt = false,
		currentUserId = '',
		readOnly = false,
		canEdit = false,
		canDelete = false,
		moderate = false,
		onEdit,
		onDelete,
		onReferenceClick,
		onAttachmentClick
	}: Props = $props();

	const isDeleted = $derived(isDeletedMessage(message));
	const isSystem = $derived(isSystemMessage(message));
	const isMine = $derived(message.author.id === currentUserId);
	const authorInitials = $derived(getInitials(message.author.name));
	const receiptLabel = $derived(
		showReceipt && isMine && !isDeleted ? (describeReceipt(receipt) ?? 'Enviada') : null
	);
	const avatarSrc = $derived(resolveApiAssetUrl(message.author.avatarUrl));
	const kindLabel = $derived(
		message.author.kind === 'responsible'
			? 'Responsável'
			: message.author.kind === 'requester'
				? 'Solicitante'
				: 'Sistema'
	);
	const formattedDate = $derived(formatDateTime(message.createdAt));
	const deletedByLabel = $derived(
		message.deletedBy && message.deletedBy.id !== message.author.id
			? ` por ${message.deletedBy.name}`
			: ''
	);
	const parsedContent = $derived(
		parseConversationContent(message.content ?? '', message.references)
	);
</script>

{#snippet referenceChip(reference: ConversationReference)}
	{#if reference.available && !readOnly && onReferenceClick}
		<button
			type="button"
			class="reference-chip"
			onclick={() => onReferenceClick?.(reference)}
			title={reference.value ?? reference.name}
		>
			<span class="reference-hash">#</span>
			<span class="reference-name">{reference.name}</span>
			{#if reference.value}
				<span class="reference-value">{reference.value}</span>
			{/if}
		</button>
	{:else}
		<span
			class="reference-chip reference-chip--static"
			class:reference-chip--unavailable={!reference.available}
			aria-disabled={!reference.available}
		>
			<span class="reference-hash">#</span>
			<span class="reference-name">{reference.name}</span>
			{#if reference.available && reference.value}
				<span class="reference-value">{reference.value}</span>
			{:else if !reference.available && reference.name !== 'Indisponível'}
				<span class="reference-value">Indisponível</span>
			{/if}
		</span>
	{/if}
{/snippet}

{#if isSystem}
	<div
		class="system-marker"
		data-testid={`conversation-message-${message.id}`}
		data-message-id={message.id}
	>
		<Icon iconName="info" iconSize="sm" />
		<span>
			{#if message.author.name}
				<strong class="system-author">{message.author.name}</strong>
			{/if}
			{message.content}
		</span>
		<time datetime={message.createdAt} title={formattedDate}>{formattedDate}</time>
	</div>
{:else}
	<article
		class="message"
		class:message--mine={isMine}
		class:message--deleted={isDeleted}
		data-testid={`conversation-message-${message.id}`}
		data-message-id={message.id}
		aria-label={`Mensagem de ${message.author.name} em ${formattedDate}`}
	>
		<div class="message-avatar" aria-hidden="true">
			{#if avatarSrc}
				<img src={avatarSrc} alt="" />
			{:else}
				<span>{authorInitials || '?'}</span>
			{/if}
		</div>

		<div class="message-body">
			<header class="message-header">
				<div class="message-author">
					<strong>{message.author.name}</strong>
					{#if message.author.kind === 'responsible'}
						<span class="author-kind">{kindLabel}</span>
					{/if}
					<time datetime={message.createdAt} title={formattedDate}>{formattedDate}</time>
				</div>
				<div class="message-meta">
					{#if message.editedAt && !isDeleted}
						<span class="meta-label">editada</span>
					{/if}
					{#if receiptLabel}
						<span class="meta-label" data-testid={`conversation-receipt-${message.id}`}>
							{receiptLabel}
						</span>
					{/if}
				</div>
			</header>

			{#if isDeleted}
				<p class="deleted-label" data-testid={`conversation-deleted-${message.id}`}>
					Mensagem removida{deletedByLabel}
					{#if message.deletedAt}
						<span class="deleted-time">· {formatDateTime(message.deletedAt)}</span>
					{/if}
				</p>
			{:else}
				{#if message.content || message.references.length > 0}
					<p class="message-content">
						{#each parsedContent.segments as segment, index (`${index}:${segment.kind}:${segment.text}`)}
							{#if segment.kind === 'text'}{segment.text}{:else}{@render referenceChip(
									segment.reference
								)}{/if}
						{/each}
						{#each parsedContent.unmatchedReferences as reference (`${reference.type}:${reference.targetId}`)}
							{@render referenceChip(reference)}{/each}
					</p>
				{/if}

				{#if message.attachments.length > 0}
					<ul class="attachment-list" aria-label="Anexos da Mensagem">
						{#each message.attachments as attachment (attachment.id)}
							<li>
								{#if !readOnly && attachment.canDownload && onAttachmentClick}
									<button
										type="button"
										class="attachment-chip"
										onclick={() => onAttachmentClick?.(attachment)}
										aria-label={`Baixar ${attachment.fileName}`}
										title={`Baixar ${attachment.fileName}`}
									>
										<Icon iconName="download" iconSize="sm" />
										<span>{attachment.fileName}</span>
										<span class="attachment-size" title={attachment.mimeType}>
											{formatConversationBytes(attachment.sizeBytes)}
										</span>
									</button>
								{:else}
									<span
										class="attachment-chip attachment-chip--static"
										aria-disabled={!attachment.canDownload}
									>
										<Icon iconName="description" iconSize="sm" />
										<span>{attachment.fileName}</span>
										<span class="attachment-size" title={attachment.mimeType}>
											{formatConversationBytes(attachment.sizeBytes)}
										</span>
									</span>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
			{/if}

			{#if !isDeleted && (canEdit || canDelete)}
				<div class="message-actions" role="group" aria-label="Ações da Mensagem">
					{#if canEdit}
						<button
							type="button"
							class="action-button"
							onclick={() => onEdit?.(message)}
							aria-label={`Editar Mensagem de ${message.author.name}`}
						>
							<Icon iconName="edit" iconSize="sm" />
							Editar
						</button>
					{/if}
					{#if canDelete}
						<button
							type="button"
							class="action-button action-button--danger"
							onclick={() => onDelete?.(message)}
							aria-label={moderate
								? `Moderar Mensagem de ${message.author.name}`
								: `Excluir Mensagem de ${message.author.name}`}
						>
							<Icon iconName="delete" iconSize="sm" />
							{moderate ? 'Moderar' : 'Excluir'}
						</button>
					{/if}
				</div>
			{/if}
		</div>
	</article>
{/if}

<style>
	.message {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		padding: 10px 12px;
		border-radius: var(--radius-sm);
		background: var(--white);
		border: 1px solid var(--border-color);
	}

	.message--mine {
		background: color-mix(in srgb, var(--tint) 62%, var(--white));
	}

	.message--deleted {
		background: var(--surface);
	}

	.message-avatar {
		flex: 0 0 auto;
		width: 34px;
		height: 34px;
		border-radius: 50%;
		overflow: hidden;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		background: var(--tint);
		color: var(--secondary-color);
		font-family: var(--font-inter);
		font-size: 12px;
		font-weight: 700;
	}

	.message-avatar img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.message-body {
		display: flex;
		flex-direction: column;
		gap: 6px;
		min-width: 0;
		flex: 1;
	}

	.message-header {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--spacing-sm);
		flex-wrap: wrap;
	}

	.message-author {
		display: flex;
		align-items: baseline;
		gap: 8px;
		flex-wrap: wrap;
		min-width: 0;
	}

	.message-author strong {
		font-family: var(--font-inter);
		font-size: 13px;
		font-weight: 700;
		color: var(--black);
	}

	.author-kind {
		font-family: var(--font-inter);
		font-size: 11px;
		font-weight: 600;
		color: var(--secondary-color);
		background: var(--tint);
		border-radius: 999px;
		padding: 1px 6px;
	}

	.message-author time,
	.system-marker time {
		font-family: var(--font-inter);
		font-size: 11px;
		color: var(--gray);
	}

	.message-meta {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.meta-label {
		font-family: var(--font-inter);
		font-size: 11px;
		color: var(--gray);
		font-style: italic;
	}

	.message-content {
		margin: 0;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		font-family: var(--font-inter);
		font-size: 14px;
		line-height: 1.5;
		color: var(--black);
	}

	.deleted-label {
		margin: 0;
		font-family: var(--font-inter);
		font-size: 13px;
		font-style: italic;
		color: var(--gray);
	}

	.deleted-time {
		font-style: normal;
	}

	.attachment-list {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		list-style: none;
		margin: 0;
		padding: 0;
	}

	.reference-chip,
	.attachment-chip {
		display: inline-flex;
		align-items: center;
		vertical-align: baseline;
		gap: 4px;
		max-width: 100%;
		border: 1px solid var(--border-color);
		border-radius: 999px;
		background: var(--surface);
		color: var(--secondary-color);
		font-family: var(--font-inter);
		font-size: 12px;
		padding: 3px 9px;
		cursor: pointer;
	}

	.reference-chip:not(.reference-chip--static):hover,
	.attachment-chip:not(.attachment-chip--static):hover:not(:disabled) {
		background: var(--tint);
	}

	.reference-chip--unavailable,
	.reference-chip--static,
	.attachment-chip--static {
		color: var(--gray);
		cursor: default;
	}

	.reference-hash {
		font-weight: 700;
		color: var(--primary-color);
	}

	.reference-name {
		font-weight: 700;
		color: var(--secondary-color);
	}

	.reference-value {
		color: var(--black);
		font-weight: 600;
		border-left: 1px solid var(--border-color);
		padding-left: 8px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		max-width: 220px;
	}

	.reference-chip--unavailable .reference-value {
		color: var(--gray);
		font-weight: 400;
	}

	.reference-chip--unavailable .reference-hash,
	.reference-chip--unavailable .reference-name {
		color: var(--gray);
	}

	.reference-chip:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 1px;
	}

	.attachment-chip:disabled {
		cursor: not-allowed;
		opacity: 0.65;
	}

	.attachment-size {
		color: var(--gray);
		font-size: 11px;
	}

	.message-actions {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
		margin-top: 2px;
	}

	.action-button {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		border: none;
		background: none;
		color: var(--secondary-color);
		font-family: var(--font-inter);
		font-size: 12px;
		font-weight: 600;
		cursor: pointer;
		padding: 2px 4px;
		border-radius: var(--radius-sm);
	}

	.action-button:hover {
		background: var(--tint);
	}

	.action-button--danger {
		color: var(--status-red);
	}

	.action-button--danger:hover {
		background: var(--status-red-bg);
	}

	.system-marker {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		flex-wrap: wrap;
		padding: 4px 8px;
		color: var(--gray);
		font-family: var(--font-inter);
		font-size: 12px;
		text-align: center;
	}

	.system-author {
		color: var(--black);
	}

	@media (max-width: 640px) {
		.message {
			padding: 8px;
		}

		.message-avatar {
			width: 28px;
			height: 28px;
		}
	}
</style>
