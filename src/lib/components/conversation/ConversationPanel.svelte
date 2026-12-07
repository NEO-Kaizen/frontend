<script lang="ts">
	import { browser } from '$app/environment';
	import { untrack } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import ConversationComposer from './ConversationComposer.svelte';
	import ConversationStateBanner from './ConversationStateBanner.svelte';
	import ConversationThread from './ConversationThread.svelte';
	import { ConversationState } from '$lib/states/conversation.svelte';
	import { toastState } from '$lib/states/toast.svelte';
	import {
		CONVERSATION_MAX_MESSAGE_LENGTH,
		type ConversationMessage,
		type ConversationReference
	} from '$lib/types/conversation';
	import {
		canComposeMessage,
		composerDisabledReason as resolveComposerDisabledReason,
		downloadConversationAttachment,
		isMessageDeletable,
		isMessageEditable,
		isMessageModeratable,
		toReferenceRequest,
		type MessageDraft,
		type MessagePermissions
	} from '$lib/services/conversation.service';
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

	const canSendMessage = $derived(canComposeMessage(composerPolicy));
	const composerDisabledReason = $derived(resolveComposerDisabledReason(composerPolicy));

	function canEdit(message: ConversationMessage): boolean {
		return !readOnly && isMessageEditable(message, permissions);
	}

	function canDelete(message: ConversationMessage): boolean {
		return !readOnly && isMessageDeletable(message, permissions);
	}

	function isModeration(message: ConversationMessage): boolean {
		return isMessageModeratable(message, permissions);
	}

	async function load(): Promise<void> {
		const result = await conversation.load({ limit: 20 });

		if (!result.ok) return;

		if (canMarkRead && result.data.unread.hasUnread) {
			await conversation.markRead();
		}

		onUnreadChange?.(conversation.unread.count);
	}

	$effect(() => {
		const key = `${protocol}:${identity?.email ?? 'session'}:${canMarkRead}`;

		if (key === initializedKey) return;

		initializedKey = key;
		conversation.initialize({ protocol, identity, canMarkRead });
		untrack(() => {
			void load();
		});
	});

	$effect(() => {
		onUnreadChange?.(conversation.unread.count);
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

	async function handleSend(content: string): Promise<Result<ConversationMessage>> {
		const draft: MessageDraft = { content, references: [], attachments: [] };
		const result = await conversation.sendMessage(draft);

		if (result.ok) announcement = 'Mensagem enviada.';

		return result;
	}

	function startEdit(message: ConversationMessage): void {
		editingMessage = message;
		editContent = message.content ?? '';
		editError = null;
	}

	function cancelEdit(): void {
		if (isSavingEdit) return;
		editingMessage = null;
		editContent = '';
		editError = null;
	}

	async function saveEdit(): Promise<void> {
		if (!editingMessage || isSavingEdit) return;

		if (editContent.trim().length === 0 && editingMessage.attachments.length === 0) {
			editError = 'A Mensagem não pode ficar vazia.';
			return;
		}

		isSavingEdit = true;
		editError = null;

		const draft: MessageDraft = {
			content: editContent,
			references: editingMessage.references.map(toReferenceRequest),
			attachments: []
		};
		const result = await conversation.editMessage(editingMessage.id, draft);

		isSavingEdit = false;

		if (!result.ok) {
			editError = result.error.message;
			return;
		}

		editingMessage = null;
		editContent = '';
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

		const url = URL.createObjectURL(result.data.blob);
		const anchor = document.createElement('a');
		anchor.href = url;
		anchor.download = result.data.fileName;
		anchor.click();
		URL.revokeObjectURL(url);
	}

	function handleReferenceClick(reference: ConversationReference): void {
		if (reference.type === 'attachment') {
			if (reference.downloadUrl) void downloadAttachment(reference.downloadUrl);
			return;
		}

		onReferenceClick?.(reference);
	}
</script>

<section class="conversation-panel" aria-labelledby={titleId}>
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

	{#if conversation.state}
		<ConversationStateBanner state={conversation.state} {mode} {readOnly} />
	{/if}

	<ConversationThread
		status={conversation.status}
		error={conversation.error}
		messages={conversation.messages}
		receipts={conversation.receipts}
		nextCursor={conversation.nextCursor}
		isLoadingOlder={conversation.isLoadingOlder}
		showReceipts={!isRequester}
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
			onSend={handleSend}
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

	.edit-error,
	.inline-error {
		margin: 0;
		font-family: var(--font-inter);
		font-size: 12px;
		color: var(--status-red);
	}
</style>
