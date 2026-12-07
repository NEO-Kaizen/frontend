<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { CONVERSATION_MAX_MESSAGE_LENGTH } from '$lib/types/conversation';
	import type { ConversationMessage } from '$lib/types/conversation';
	import type { Result } from '$lib/types/result';

	interface Props {
		disabled?: boolean;
		disabledReason?: string;
		isSending?: boolean;
		serverError?: string | null;
		placeholder?: string;
		onSend?: (content: string) => Promise<Result<ConversationMessage>>;
		onTyping?: () => void;
	}

	let {
		disabled = false,
		disabledReason = '',
		isSending = false,
		serverError = null,
		placeholder = 'Escreva uma Mensagem…',
		onSend,
		onTyping
	}: Props = $props();

	let content = $state('');
	let localError = $state<string | null>(null);
	let textarea = $state<HTMLTextAreaElement | null>(null);

	const remaining = $derived(CONVERSATION_MAX_MESSAGE_LENGTH - content.length);
	const canSend = $derived(!disabled && !isSending && content.trim().length > 0);
	const errorMessage = $derived(localError ?? serverError);

	function handleInput(): void {
		localError = null;
		onTyping?.();
	}

	async function send(): Promise<void> {
		if (!canSend || !onSend) return;

		localError = null;
		const result = await onSend(content);

		if (result.ok) {
			content = '';
			textarea?.focus();
			return;
		}

		localError = result.error.message;
	}

	function handleKeydown(event: KeyboardEvent): void {
		if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
			event.preventDefault();
			void send();
		}
	}
</script>

<form
	class="composer"
	class:composer--disabled={disabled}
	onsubmit={(event) => {
		event.preventDefault();
		void send();
	}}
>
	<label class="sr-only" for="conversation-composer">Mensagem da Conversa</label>
	<textarea
		id="conversation-composer"
		bind:this={textarea}
		bind:value={content}
		maxlength={CONVERSATION_MAX_MESSAGE_LENGTH}
		{disabled}
		{placeholder}
		rows="3"
		oninput={handleInput}
		onkeydown={handleKeydown}
		aria-describedby={disabled && disabledReason ? 'conversation-composer-reason' : undefined}
	></textarea>

	{#if disabled && disabledReason}
		<p id="conversation-composer-reason" class="composer-reason">{disabledReason}</p>
	{/if}

	<div class="composer-footer">
		<div class="composer-help">
			<span class="char-counter" class:char-counter--limit={remaining < 200}>
				{content.length}/{CONVERSATION_MAX_MESSAGE_LENGTH}
			</span>
			<span class="keyboard-hint">Ctrl + Enter para enviar</span>
		</div>
		<Button type="submit" variant="primary" disabled={!canSend} loading={isSending}>
			<Icon iconName="send" iconSize="sm" />
			<span>{isSending ? 'Enviando…' : 'Enviar'}</span>
		</Button>
	</div>

	{#if errorMessage}
		<p class="composer-error" role="alert">{errorMessage}</p>
	{/if}
</form>

<style>
	.composer {
		display: flex;
		flex-direction: column;
		gap: 8px;
		border-top: 1px solid var(--border-color);
		padding-top: var(--spacing-md);
	}

	.composer textarea {
		width: 100%;
		min-height: 76px;
		resize: vertical;
		border: 1px solid var(--border-color);
		border-radius: var(--radius-sm);
		background: var(--white);
		color: var(--black);
		font-family: var(--font-inter);
		font-size: 14px;
		line-height: 1.45;
		padding: 10px 12px;
	}

	.composer textarea:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 1px;
	}

	.composer textarea:disabled {
		background: var(--surface);
		color: var(--gray);
		cursor: not-allowed;
	}

	.composer-footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--spacing-sm);
		flex-wrap: wrap;
	}

	.composer-help {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}

	.char-counter,
	.keyboard-hint,
	.composer-reason {
		font-family: var(--font-inter);
		font-size: 11px;
		color: var(--gray);
	}

	.char-counter--limit {
		color: var(--status-red);
		font-weight: 700;
	}

	.composer-reason {
		margin: 0;
	}

	.composer-error {
		margin: 0;
		font-family: var(--font-inter);
		font-size: 12px;
		color: var(--status-red);
	}
</style>
