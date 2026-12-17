<script lang="ts">
	import { tick } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import ConversationMessage from './ConversationMessage.svelte';
	import type {
		ConversationAttachment,
		ConversationMessage as ConversationMessageType,
		ConversationReceipt,
		ConversationReference
	} from '$lib/types/conversation';
	import type { ConversationStatus } from '$lib/states/conversation.svelte';

	interface Props {
		status: ConversationStatus;
		error: string | null;
		messages: ConversationMessageType[];
		receipts?: ConversationReceipt[];
		nextCursor?: string | null;
		isLoadingOlder?: boolean;
		showReceipts?: boolean;
		currentUserId?: string;
		readOnly?: boolean;
		canEditMessage?: (message: ConversationMessageType) => boolean;
		canDeleteMessage?: (message: ConversationMessageType) => boolean;
		isModeration?: (message: ConversationMessageType) => boolean;
		onRetry?: () => void;
		onLoadOlder?: () => Promise<unknown> | void;
		onEdit?: (message: ConversationMessageType) => void;
		onDelete?: (message: ConversationMessageType) => void;
		onReferenceClick?: (reference: ConversationReference) => void;
		onAttachmentClick?: (attachment: ConversationAttachment) => void;
	}

	let {
		status,
		error,
		messages,
		receipts = [],
		nextCursor = null,
		isLoadingOlder = false,
		showReceipts = false,
		currentUserId = '',
		readOnly = false,
		canEditMessage,
		canDeleteMessage,
		isModeration,
		onRetry,
		onLoadOlder,
		onEdit,
		onDelete,
		onReferenceClick,
		onAttachmentClick
	}: Props = $props();

	const receiptByMessage = $derived(
		new Map(receipts.map((receipt) => [receipt.messageId, receipt]))
	);

	let threadElement = $state<HTMLElement | null>(null);
	let lastNewestId = '';

	$effect(() => {
		const newestId = messages.at(-1)?.id ?? '';

		if (status === 'ready' && newestId && newestId !== lastNewestId) {
			lastNewestId = newestId;
			void tick().then(() => {
				if (threadElement) threadElement.scrollTop = threadElement.scrollHeight;
			});
			return;
		}

		lastNewestId = newestId;
	});

	async function loadOlder(): Promise<void> {
		const previousHeight = threadElement?.scrollHeight ?? 0;
		const previousTop = threadElement?.scrollTop ?? 0;

		await onLoadOlder?.();
		await tick();

		if (!threadElement) return;

		// Preserva a posição de leitura: o conteúdo anterior é prependado e o
		// navegador não mantém o ponto de referência sozinho.
		threadElement.scrollTop = Math.max(
			0,
			threadElement.scrollHeight - previousHeight + previousTop
		);
	}
</script>

<div class="thread-wrap" data-testid="conversation-thread">
	{#if status === 'idle' || status === 'loading'}
		<div class="thread-loading" role="status" aria-busy="true" aria-label="Carregando Conversa">
			{#each [0, 1, 2] as item (item)}
				<div class="skeleton-message">
					<span class="skeleton skeleton-avatar" aria-hidden="true"></span>
					<span class="skeleton skeleton-line" aria-hidden="true"></span>
				</div>
			{/each}
			<p class="sr-only">Carregando mensagens…</p>
		</div>
	{:else if status === 'error'}
		<div class="thread-error" role="alert">
			<p>{error ?? 'Não foi possível carregar a Conversa.'}</p>
			{#if onRetry}
				<Button variant="outline-neutral" onclick={onRetry}>Tentar novamente</Button>
			{/if}
		</div>
	{:else}
		{#if nextCursor}
			<div class="thread-older">
				<Button
					variant="outline-neutral"
					loading={isLoadingOlder}
					disabled={isLoadingOlder}
					onclick={() => void loadOlder()}
				>
					{isLoadingOlder ? 'Carregando…' : 'Carregar mensagens anteriores'}
				</Button>
			</div>
		{/if}

		{#if messages.length === 0}
			<p class="thread-empty" role="status">
				Nenhuma Mensagem ainda. A Conversa será exibida aqui.
			</p>
		{:else}
			<div
				class="thread"
				role="log"
				aria-live="off"
				aria-label="Histórico da Conversa"
				bind:this={threadElement}
			>
				{#each messages as message (message.id)}
					<ConversationMessage
						{message}
						receipt={receiptByMessage.get(message.id) ?? null}
						showReceipt={showReceipts}
						{currentUserId}
						{readOnly}
						canEdit={canEditMessage?.(message) ?? false}
						canDelete={canDeleteMessage?.(message) ?? false}
						moderate={isModeration?.(message) ?? false}
						{onEdit}
						{onDelete}
						{onReferenceClick}
						{onAttachmentClick}
					/>
				{/each}
			</div>
		{/if}
	{/if}
</div>

<style>
	.thread-wrap {
		display: flex;
		flex-direction: column;
		min-height: 0;
		gap: var(--spacing-sm);
	}

	.thread {
		display: flex;
		flex-direction: column;
		gap: 8px;
		overflow-y: auto;
		max-height: min(58vh, 560px);
		padding: 2px;
		scroll-behavior: smooth;
	}

	.thread-older {
		display: flex;
		justify-content: center;
	}

	.thread-loading {
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 8px 0;
	}

	.skeleton-message {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.skeleton {
		display: inline-block;
		background: var(--gray);
		opacity: 0.25;
		border-radius: var(--radius-sm);
		animation: shimmer 1.4s ease-in-out infinite;
	}

	.skeleton-avatar {
		width: 34px;
		height: 34px;
		border-radius: 50%;
		flex-shrink: 0;
	}

	.skeleton-line {
		width: 65%;
		height: 14px;
	}

	.thread-empty {
		margin: 0;
		padding: var(--spacing-xl) var(--spacing-md);
		text-align: center;
		font-family: var(--font-inter);
		font-size: 14px;
		color: var(--gray);
	}

	.thread-error {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--spacing-sm);
		padding: var(--spacing-xl) var(--spacing-md);
		text-align: center;
		font-family: var(--font-inter);
		color: var(--status-red);
	}

	.thread-error p {
		margin: 0;
		font-size: 14px;
	}

	@keyframes shimmer {
		0%,
		100% {
			opacity: 0.25;
		}
		50% {
			opacity: 0.45;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.thread {
			scroll-behavior: auto;
		}

		.skeleton {
			animation: none;
		}
	}
</style>
