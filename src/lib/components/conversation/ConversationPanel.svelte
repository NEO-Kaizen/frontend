<script lang="ts">
	import { browser } from '$app/environment';
	import { onDestroy, untrack } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import ConversationComposer from './ConversationComposer.svelte';
	import ConversationStateBanner from './ConversationStateBanner.svelte';
	import ConversationThread from './ConversationThread.svelte';
	import ConversationTypingIndicator from './ConversationTypingIndicator.svelte';
	import { ConversationState } from '$lib/states/conversation.svelte';
	import { conversationPresence } from '$lib/states/conversation-presence.svelte';
	import { notificationState } from '$lib/states/notification.svelte';
	import { toastState } from '$lib/states/toast.svelte';
	import {
		CONVERSATION_MAX_MESSAGE_LENGTH,
		type ConversationMessage,
		type ConversationReference
	} from '$lib/types/conversation';
	import {
		CONVERSATION_ACCEPT_ATTRIBUTE,
		CONVERSATION_MAX_ATTACHMENTS
	} from '$lib/constants/conversation-files';
	import { resolveConversationFileMime } from '$lib/utils/conversation-file';
	import {
		downloadConversationAttachment,
		resolveComposerState,
		isMessageDeletable,
		isMessageEditable,
		formatConversationBytes,
		isMessageModeratable,
		toReferenceRequest,
		type MessageDraft,
		type MessagePermissions
	} from '$lib/services/conversation.service';
	import { validateConversationAttachmentSelection } from '$lib/services/conversation-attachments';
	import {
		parseConversationContent,
		stripUnavailableReferences
	} from '$lib/utils/conversation-reference-content';
	import { triggerBlobDownload } from '$lib/utils/download-file';
	import type { RequesterIdentity } from '$lib/types/requester-tracking';
	import type { Result } from '$lib/types/result';

	interface Props {
		protocol: string;
		mode: 'tracking' | 'internal';
		identity?: RequesterIdentity | null;
		viewerId?: string;
		isRequester?: boolean;
		readOnly?: boolean;
		canWrite?: boolean;
		canReply?: boolean;
		canModerate?: boolean;
		canMarkRead?: boolean;
		canManageMessages?: boolean;
		enableRealtime?: boolean;
		enablePolling?: boolean;
		onUnreadChange?: (count: number) => void;
		onReferenceClick?: (reference: ConversationReference) => void;
	}

	let {
		protocol,
		mode,
		identity = null,
		viewerId = '',
		isRequester = false,
		readOnly = false,
		canWrite = false,
		canReply = false,
		canModerate = false,
		canMarkRead = true,
		canManageMessages = true,
		enableRealtime = false,
		enablePolling = false,
		onUnreadChange,
		onReferenceClick
	}: Props = $props();

	const conversation = new ConversationState();
	const titleId = $derived(`conversation-title-${mode}`);

	let initializedKey = $state('');
	let lastNewestId = '';
	let announcement = $state('');
	let editingMessage = $state<ConversationMessage | null>(null);
	let editContent = $state('');
	let editError = $state<string | null>(null);
	let editAttachments = $state<File[]>([]);
	let editRemovedIds = $state<string[]>([]);
	let editSelectionErrors = $state<{ fileName: string; message: string }[]>([]);
	let editFileInput = $state<HTMLInputElement | null>(null);
	let isSavingEdit = $state(false);
	let deleteTarget = $state<ConversationMessage | null>(null);
	let isDeleting = $state(false);
	// Reavalia a janela de 15 minutos mesmo sem interação do usuário.
	let now = $state(Date.now());

	const permissions = $derived<MessagePermissions>({
		actorId: viewerId,
		isRequester,
		canReply,
		canWrite,
		canModerate,
		responseLocked: conversation.state?.responseLocked ?? true,
		isTerminal: conversation.state?.isTerminal ?? false,
		now
	});

	const composerPolicy = $derived({
		state: conversation.state,
		isRequester,
		canReply,
		canWrite,
		readOnly,
		hasError: conversation.status === 'error'
	});

	const editRemainingExistingAttachments = $derived(
		editingMessage?.attachments.filter((attachment) => !editRemovedIds.includes(attachment.id)) ??
			[]
	);
	const editRemainingAttachments = $derived(
		editRemainingExistingAttachments.length + editAttachments.length
	);
	const editRemainingBytes = $derived(
		editRemainingExistingAttachments.reduce((sum, attachment) => sum + attachment.sizeBytes, 0) +
			editAttachments.reduce((sum, file) => sum + file.size, 0)
	);
	const editRemainingSlots = $derived(CONVERSATION_MAX_ATTACHMENTS - editRemainingAttachments);

	const composerState = $derived(resolveComposerState(composerPolicy));
	const canSendMessage = $derived(composerState.canSend);
	const composerDisabledReason = $derived(composerState.disabledReason);

	function canEdit(message: ConversationMessage): boolean {
		return !readOnly && canManageMessages && isMessageEditable(message, permissions);
	}

	function canDelete(message: ConversationMessage): boolean {
		return (
			!readOnly &&
			canManageMessages &&
			isMessageDeletable(message, permissions) &&
			(message.author.id === viewerId || canModerate)
		);
	}

	function isModeration(message: ConversationMessage): boolean {
		return isMessageModeratable(message, permissions);
	}

	async function load(): Promise<void> {
		if (conversation.status === 'loading') return;

		const result = await conversation.load({ limit: 20 });

		if (!result.ok) return;

		if (canMarkRead && document.visibilityState === 'visible' && result.data.unread.hasUnread) {
			await conversation.markRead();
		}

		// O GET/PUT da Conversa marca as Notificações correspondentes no
		// backend; atualiza o sino local sem esperar um evento SSE.
		if (canMarkRead) void notificationState.refresh();

		onUnreadChange?.(conversation.unread.count);

		if (enableRealtime) conversation.connectRealtime();
		if (enablePolling) conversation.startPolling();
	}

	$effect(() => {
		const key = `${protocol}:${identity?.email ?? 'session'}:${canMarkRead}`;

		if (key === initializedKey) return;

		initializedKey = key;
		conversation.initialize({
			protocol,
			identity,
			canMarkRead,
			enableRealtime,
			enablePolling
		});
		untrack(() => {
			void load();
		});
	});

	$effect(() => {
		onUnreadChange?.(conversation.unread.count);
	});

	$effect(() => {
		if (!browser) return;

		untrack(() => conversationPresence.setOpen(protocol, true));
		const onVisibility = () =>
			untrack(() => conversationPresence.setVisible(document.visibilityState === 'visible'));

		onVisibility();
		document.addEventListener('visibilitychange', onVisibility);

		return () => {
			document.removeEventListener('visibilitychange', onVisibility);
			untrack(() => conversationPresence.setOpen(protocol, false));
		};
	});

	onDestroy(() => {
		conversationPresence.setOpen(protocol, false);
		conversation.disconnectRealtime();
	});

	$effect(() => {
		if (!browser) return;

		const timer = window.setInterval(() => {
			now = Date.now();
		}, 30_000);
		const refresh = () => {
			if (conversation.status === 'ready') void load();
		};
		const onVisibility = () => {
			if (document.visibilityState === 'visible') refresh();
		};

		window.addEventListener('focus', refresh);
		document.addEventListener('visibilitychange', onVisibility);

		return () => {
			window.clearInterval(timer);
			window.removeEventListener('focus', refresh);
			document.removeEventListener('visibilitychange', onVisibility);
		};
	});

	$effect(() => {
		const newestId = conversation.messages.at(-1)?.id ?? '';

		// Carregar páginas antigas não pode anunciar "nova mensagem" nem pular
		// para o fim: só uma Mensagem mais recente que a última conhecida conta.
		if (newestId && lastNewestId && newestId !== lastNewestId) {
			announcement = 'Nova mensagem na Conversa.';
		}

		lastNewestId = newestId;
	});

	async function handleSend(draft: MessageDraft): Promise<Result<ConversationMessage>> {
		const result = await conversation.sendMessage(draft);

		if (result.ok) announcement = 'Mensagem enviada.';

		return result;
	}

	async function toggleResponse(): Promise<void> {
		if (!conversation.state || conversation.isUpdatingResponse) return;

		const shouldUnlock = conversation.state.responseLocked;
		const result = await conversation.setResponse(shouldUnlock);

		if (!result.ok) {
			toastState.add(result.error.message, 'error');
			return;
		}

		announcement = shouldUnlock ? 'Resposta liberada.' : 'Resposta bloqueada.';
	}

	function startEdit(message: ConversationMessage): void {
		editingMessage = message;
		// Mensagens legadas não têm token no texto: materializa os que faltam ao
		// final para que salvar a edição não descarte essas Referências.
		const baseContent = message.content ?? '';
		const legacyTokens = parseConversationContent(baseContent, message.references)
			.unmatchedReferences.map((reference) => `#${reference.name}`)
			.join(' ');
		const separator = baseContent && legacyTokens && !/\s$/.test(baseContent) ? ' ' : '';
		editContent = `${baseContent}${separator}${legacyTokens}`;
		editAttachments = [];
		editRemovedIds = [];
		editSelectionErrors = [];
		editError = null;
	}

	function cancelEdit(): void {
		if (isSavingEdit) return;
		editingMessage = null;
		editContent = '';
		editAttachments = [];
		editRemovedIds = [];
		editSelectionErrors = [];
		editError = null;
	}

	function addEditFiles(event: Event): void {
		const input = event.currentTarget as HTMLInputElement;
		const files = Array.from(input.files ?? []);

		if (files.length > 0) {
			const result = validateConversationAttachmentSelection(files, {
				existingCount: editRemainingAttachments,
				existingBytes: editRemainingBytes
			});
			editAttachments = [...editAttachments, ...result.valid];
			editSelectionErrors = result.rejected.map((entry) => ({
				fileName: entry.file.name,
				message: entry.message
			}));
		}

		input.value = '';
	}

	function removeNewEditAttachment(index: number): void {
		editAttachments = editAttachments.filter((_, currentIndex) => currentIndex !== index);
	}

	function removeExistingEditAttachment(attachmentId: string): void {
		editRemovedIds = editRemovedIds.includes(attachmentId)
			? editRemovedIds.filter((id) => id !== attachmentId)
			: [...editRemovedIds, attachmentId];
	}

	async function saveEdit(): Promise<void> {
		if (!editingMessage || isSavingEdit) return;

		// Referências cujo alvo sumiu não podem ser reenviadas: o backend as
		// recusaria e impediria até a correção do texto. Um único parse da lista
		// completa remove os tokens delas e fica só com as disponíveis presentes.
		const prepared = stripUnavailableReferences(editContent, editingMessage.references);

		if (prepared.content.trim().length === 0 && editRemainingAttachments === 0) {
			editError = 'A Mensagem não pode ficar vazia.';
			return;
		}

		isSavingEdit = true;
		editError = null;

		const draft: MessageDraft = {
			content: prepared.content,
			references: prepared.references.map(toReferenceRequest),
			attachments: editAttachments
		};
		const result = await conversation.editMessage(editingMessage.id, draft, editRemovedIds);

		isSavingEdit = false;

		if (!result.ok) {
			editError = result.error.message;
			return;
		}

		editingMessage = null;
		editContent = '';
		editAttachments = [];
		editRemovedIds = [];
		editSelectionErrors = [];
		announcement = 'Mensagem editada.';
	}

	async function confirmDelete(): Promise<void> {
		if (!deleteTarget || isDeleting) return;

		isDeleting = true;
		const result = await conversation.deleteMessage(deleteTarget.id);
		isDeleting = false;

		if (!result.ok) {
			toastState.add(result.error.message, 'error');
			return;
		}

		announcement = 'Mensagem removida.';
		deleteTarget = null;
	}

	async function downloadAttachment(downloadUrl: string): Promise<void> {
		const result = await downloadConversationAttachment(protocol, downloadUrl, identity);

		if (!result.ok) {
			toastState.add(result.error.message, 'error');
			return;
		}

		triggerBlobDownload(result.data.blob, result.data.fileName);
	}

	function handleReferenceClick(reference: ConversationReference): void {
		if (reference.type === 'attachment') {
			if (reference.downloadUrl) void downloadAttachment(reference.downloadUrl);
			return;
		}

		onReferenceClick?.(reference);
	}
</script>

<section
	class="conversation-panel"
	aria-labelledby={titleId}
	data-realtime={conversation.connectionStatus}
>
	<header class="panel-header">
		<div>
			<h2 id={titleId}>Conversa</h2>
			<p>Histórico de Mensagens entre o Solicitante e o Responsável.</p>
		</div>
		{#if canMarkRead && conversation.unread.hasUnread}
			<span class="unread-pill" aria-label={`${conversation.unread.count} mensagens não lidas`}>
				{conversation.unread.count}
			</span>
		{/if}
	</header>

	<p class="sr-only" aria-live="polite">{announcement}</p>

	{#if conversation.typingAuthor && conversation.typingAuthor.id !== viewerId}
		<ConversationTypingIndicator author={conversation.typingAuthor} />
	{/if}

	{#if conversation.state}
		<div class="state-row">
			<div class="state-banner-slot">
				<ConversationStateBanner state={conversation.state} {mode} {readOnly} {canManageMessages} />
			</div>
			{#if mode === 'internal' && canWrite && !conversation.state.awaitingResponsible && !conversation.state.isTerminal}
				<Button
					variant={conversation.state.responseLocked ? 'primary' : 'outline-neutral'}
					loading={conversation.isUpdatingResponse}
					disabled={conversation.isUpdatingResponse}
					onclick={() => void toggleResponse()}
				>
					<Icon iconName={conversation.state.responseLocked ? 'lockOpen' : 'lock'} iconSize="sm" />
					<span>
						{conversation.state.responseLocked ? 'Liberar resposta' : 'Bloquear resposta'}
					</span>
				</Button>
			{/if}
		</div>
	{/if}

	<ConversationThread
		status={conversation.status}
		error={conversation.error}
		messages={conversation.messages}
		receipts={conversation.receipts}
		nextCursor={conversation.nextCursor}
		isLoadingOlder={conversation.isLoadingOlder}
		showReceipts={true}
		currentUserId={viewerId}
		canEditMessage={canEdit}
		canDeleteMessage={canDelete}
		{isModeration}
		{readOnly}
		onRetry={() => void load()}
		onLoadOlder={() => conversation.loadOlder()}
		onEdit={startEdit}
		onDelete={(message) => (deleteTarget = message)}
		onAttachmentClick={readOnly
			? undefined
			: (attachment) => void downloadAttachment(attachment.downloadUrl)}
		onReferenceClick={readOnly ? undefined : handleReferenceClick}
	/>

	{#if editingMessage}
		<form
			class="edit-form"
			onsubmit={(event) => {
				event.preventDefault();
				void saveEdit();
			}}
		>
			<label for="conversation-edit">Editar Mensagem</label>
			<textarea
				id="conversation-edit"
				bind:value={editContent}
				maxlength={CONVERSATION_MAX_MESSAGE_LENGTH}
				rows="3"></textarea>

			{#if editingMessage.references.some((reference) => !reference.available)}
				<ul class="edit-references" aria-label="Referências indisponíveis">
					{#each editingMessage.references.filter((reference) => !reference.available) as reference (`${reference.type}:${reference.targetId}`)}
						<li class="unavailable">
							<span>#{reference.name}</span>
							<span class="file-meta">Será removida ao salvar.</span>
						</li>
					{/each}
				</ul>
			{/if}

			{#if editingMessage.attachments.length > 0}
				<ul class="edit-attachments" aria-label="Anexos atuais">
					{#each editingMessage.attachments as attachment (attachment.id)}
						{@const removed = editRemovedIds.includes(attachment.id)}
						<li class:removed>
							<span class="file-name">{attachment.fileName}</span>
							<span class="file-meta">{formatConversationBytes(attachment.sizeBytes)}</span>
							<button
								type="button"
								class="edit-attachment-action"
								onclick={() => removeExistingEditAttachment(attachment.id)}
							>
								{removed ? 'Restaurar' : 'Remover'}
							</button>
						</li>
					{/each}
				</ul>
			{/if}

			{#if editAttachments.length > 0}
				<ul class="edit-attachments" aria-label="Novos anexos">
					{#each editAttachments as file, index (file.name + file.size + file.type)}
						<li>
							<span class="file-name">{file.name}</span>
							<span class="file-meta"
								>{formatConversationBytes(file.size)} · {resolveConversationFileMime(file)}</span
							>
							<button
								type="button"
								class="edit-attachment-action"
								onclick={() => removeNewEditAttachment(index)}
							>
								Remover
							</button>
						</li>
					{/each}
				</ul>
			{/if}

			{#if editSelectionErrors.length > 0}
				<ul class="edit-selection-errors" role="alert">
					{#each editSelectionErrors as error (error.fileName + error.message)}
						<li>{error.fileName}: {error.message}</li>
					{/each}
				</ul>
			{/if}

			<div class="edit-attachment-tools">
				<button
					type="button"
					class="edit-attach-button"
					disabled={editRemainingSlots <= 0}
					onclick={() => editFileInput?.click()}
				>
					Anexar
				</button>
				<input
					bind:this={editFileInput}
					type="file"
					multiple
					accept={CONVERSATION_ACCEPT_ATTRIBUTE}
					onchange={addEditFiles}
					class="file-input"
					data-testid="conversation-edit-file-input"
					aria-label="Adicionar anexos à Mensagem"
				/>
				<span class="file-meta">
					{editRemainingAttachments}/{CONVERSATION_MAX_ATTACHMENTS} ·
					{formatConversationBytes(editRemainingBytes)}
				</span>
			</div>

			<div class="edit-actions">
				<Button variant="outline-neutral" disabled={isSavingEdit} onclick={cancelEdit}>
					Cancelar
				</Button>
				<Button type="submit" variant="primary" loading={isSavingEdit}>Salvar</Button>
			</div>
			{#if editError}
				<p class="edit-error" role="alert">{editError}</p>
			{/if}
		</form>
	{:else}
		<ConversationComposer
			disabled={!canSendMessage}
			disabledReason={composerDisabledReason}
			isSending={conversation.isSending}
			catalog={conversation.catalog}
			onSend={handleSend}
			onTyping={() => conversation.notifyTyping()}
		/>
	{/if}

	{#if conversation.error && conversation.status === 'ready'}
		<p class="inline-error" role="alert">{conversation.error}</p>
	{/if}
</section>

<ConfirmDialog
	open={deleteTarget !== null}
	title="Remover Mensagem"
	description={deleteTarget && deleteTarget.author.id !== viewerId
		? 'A Mensagem será removida para todos os participantes. O conteúdo original permanece na Auditoria.'
		: 'A Mensagem será marcada como removida. O conteúdo original permanece na Auditoria.'}
	confirmLabel="Remover"
	onConfirm={() => void confirmDelete()}
	onClose={() => {
		if (!isDeleting) deleteTarget = null;
	}}
/>

<style>
	.conversation-panel {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
		min-width: 0;
	}

	.panel-header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--spacing-sm);
	}

	.panel-header h2 {
		margin: 0;
		font-family: var(--font-montserrat);
		font-size: 18px;
		font-weight: 700;
		color: var(--heading-color);
	}

	.panel-header p {
		margin: 2px 0 0;
		font-family: var(--font-inter);
		font-size: 12px;
		color: var(--gray);
	}

	.state-row {
		display: flex;
		align-items: flex-start;
		gap: var(--spacing-sm);
		flex-wrap: wrap;
	}

	.state-banner-slot {
		flex: 1;
		min-width: min(240px, 100%);
	}

	.unread-pill {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 22px;
		height: 22px;
		padding: 0 7px;
		border-radius: 999px;
		background: var(--status-red);
		color: var(--on-dark);
		font-family: var(--font-inter);
		font-size: 12px;
		font-weight: 700;
	}

	.edit-form {
		display: flex;
		flex-direction: column;
		gap: 8px;
		border-top: 1px solid var(--border-color);
		padding-top: var(--spacing-md);
	}

	.edit-form label {
		font-family: var(--font-inter);
		font-size: 12px;
		font-weight: 700;
		color: var(--black);
	}

	.edit-form textarea {
		width: 100%;
		border: 1px solid var(--border-color);
		border-radius: var(--radius-sm);
		padding: 10px 12px;
		font-family: var(--font-inter);
		font-size: 14px;
		line-height: 1.45;
		resize: vertical;
	}

	.edit-actions {
		display: flex;
		justify-content: flex-end;
		gap: var(--spacing-sm);
	}

	.edit-references,
	.edit-attachments {
		display: flex;
		flex-direction: column;
		gap: 4px;
		list-style: none;
		margin: 0;
		padding: 0;
	}

	.edit-references li {
		display: flex;
		align-items: center;
		gap: 6px;
		font-family: var(--font-inter);
		font-size: 12px;
		color: var(--secondary-color);
	}

	.edit-references li.unavailable {
		color: var(--gray);
	}

	.edit-attachments li {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 5px 8px;
		background: var(--surface);
		border: 1px solid var(--border-color);
		border-radius: var(--radius-sm);
		font-family: var(--font-inter);
		font-size: 12px;
	}

	.edit-attachments li.removed {
		opacity: 0.55;
		text-decoration: line-through;
	}

	.edit-attachment-action,
	.edit-attach-button {
		border: 1px solid var(--border-color);
		border-radius: var(--radius-sm);
		background: var(--white);
		color: var(--secondary-color);
		font-family: var(--font-inter);
		font-size: 12px;
		font-weight: 600;
		padding: 2px 7px;
		cursor: pointer;
	}

	.edit-attachment-action {
		margin-left: auto;
	}

	.edit-attach-button:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}

	.edit-attachment-tools {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.file-input {
		display: none;
	}

	.file-name {
		font-weight: 600;
		color: var(--black);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.file-meta {
		color: var(--gray);
		font-size: 11px;
	}

	.edit-selection-errors {
		margin: 0;
		padding-left: 18px;
		color: var(--status-red);
		font-family: var(--font-inter);
		font-size: 12px;
	}

	.edit-error,
	.inline-error {
		margin: 0;
		font-family: var(--font-inter);
		font-size: 12px;
		color: var(--status-red);
	}
</style>
