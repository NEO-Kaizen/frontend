<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { formatConversationBytes, type MessageDraft } from '$lib/services/conversation.service';
	import {
		CONVERSATION_ACCEPT_ATTRIBUTE,
		CONVERSATION_FORMATS_LABEL,
		CONVERSATION_MAX_ATTACHMENTS,
		CONVERSATION_MAX_MESSAGE_LENGTH,
		resolveConversationFileMime,
		type ConversationMessage
	} from '$lib/types/conversation';
	import { validateConversationAttachmentSelection } from '$lib/services/conversation-attachments';
	import type { Result } from '$lib/types/result';

	interface Props {
		disabled?: boolean;
		disabledReason?: string;
		isSending?: boolean;
		serverError?: string | null;
		placeholder?: string;
		onSend?: (draft: MessageDraft) => Promise<Result<ConversationMessage>>;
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
	let attachments = $state<File[]>([]);
	let selectionErrors = $state<{ fileName: string; message: string }[]>([]);
	let localError = $state<string | null>(null);
	let textarea = $state<HTMLTextAreaElement | null>(null);
	let fileInput = $state<HTMLInputElement | null>(null);

	const remaining = $derived(CONVERSATION_MAX_MESSAGE_LENGTH - content.length);
	const totalBytes = $derived(attachments.reduce((sum, file) => sum + file.size, 0));
	const canSend = $derived(
		!disabled && !isSending && (content.trim().length > 0 || attachments.length > 0)
	);
	const errorMessage = $derived(localError ?? serverError);
	const remainingSlots = $derived(CONVERSATION_MAX_ATTACHMENTS - attachments.length);

	function handleInput(): void {
		localError = null;
		onTyping?.();
	}

	function openFilePicker(): void {
		if (disabled || isSending) return;
		fileInput?.click();
	}

	function handleFiles(event: Event): void {
		const input = event.currentTarget as HTMLInputElement;
		const files = Array.from(input.files ?? []);

		if (files.length > 0) {
			const result = validateConversationAttachmentSelection(files, {
				alreadySelected: attachments
			});
			attachments = [...attachments, ...result.valid];
			selectionErrors = result.rejected.map((entry) => ({
				fileName: entry.file.name,
				message: entry.message
			}));
		}

		input.value = '';
	}

	function removeAttachment(index: number): void {
		if (isSending) return;
		attachments = attachments.filter((_, currentIndex) => currentIndex !== index);
		selectionErrors = [];
	}

	async function send(): Promise<void> {
		if (!canSend || !onSend) return;

		localError = null;
		const result = await onSend({
			content,
			references: [],
			attachments
		});

		if (result.ok) {
			content = '';
			attachments = [];
			selectionErrors = [];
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

	{#if attachments.length > 0}
		<ul class="selected-attachments" aria-label="Anexos selecionados">
			{#each attachments as file, index (file.name + file.size + file.type)}
				<li class="selected-attachment">
					<Icon iconName="description" iconSize="sm" />
					<span class="file-name">{file.name}</span>
					<span class="file-meta">
						{formatConversationBytes(file.size)} · {resolveConversationFileMime(file)}
					</span>
					<button
						type="button"
						class="remove-file"
						onclick={() => removeAttachment(index)}
						disabled={isSending}
						aria-label={`Remover anexo ${file.name}`}
					>
						<Icon iconName="close" iconSize="sm" />
					</button>
				</li>
			{/each}
		</ul>
	{/if}

	{#if selectionErrors.length > 0}
		<ul class="selection-errors" role="alert">
			{#each selectionErrors as error (error.fileName + error.message)}
				<li>{error.fileName}: {error.message}</li>
			{/each}
		</ul>
	{/if}

	<div class="composer-footer">
		<div class="composer-tools">
			<button
				type="button"
				class="attach-button"
				onclick={openFilePicker}
				disabled={disabled || isSending || remainingSlots <= 0}
				title={remainingSlots <= 0
					? `Limite de ${CONVERSATION_MAX_ATTACHMENTS} anexos atingido`
					: 'Anexar arquivos'}
			>
				<Icon iconName="cloudUpload" iconSize="sm" />
				<span>Anexar</span>
			</button>
			<span class="attachment-counter">
				{attachments.length}/{CONVERSATION_MAX_ATTACHMENTS}
				{#if totalBytes > 0}
					· {formatConversationBytes(totalBytes)}
				{/if}
			</span>
			<input
				bind:this={fileInput}
				type="file"
				multiple
				accept={CONVERSATION_ACCEPT_ATTRIBUTE}
				onchange={handleFiles}
				disabled={disabled || isSending}
				class="file-input"
				data-testid="conversation-file-input"
				aria-label="Selecionar anexos da Mensagem"
			/>
		</div>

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

	<p class="formats-hint">
		Até {CONVERSATION_MAX_ATTACHMENTS} arquivos ({CONVERSATION_FORMATS_LABEL}): documentos até 10 MB
		e imagens até 30 MB (50 MB por Mensagem).
	</p>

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

	.composer-tools,
	.composer-help {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}

	.attach-button {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		border: 1px solid var(--border-color);
		border-radius: var(--radius-sm);
		background: var(--white);
		color: var(--secondary-color);
		font-family: var(--font-inter);
		font-size: 12px;
		font-weight: 600;
		padding: 4px 8px;
		cursor: pointer;
	}

	.attach-button:hover:not(:disabled) {
		background: var(--tint);
	}

	.attach-button:disabled {
		color: var(--gray);
		cursor: not-allowed;
		opacity: 0.6;
	}

	.file-input {
		display: none;
	}

	.attachment-counter,
	.char-counter,
	.keyboard-hint,
	.composer-reason,
	.formats-hint {
		font-family: var(--font-inter);
		font-size: 11px;
		color: var(--gray);
	}

	.char-counter--limit {
		color: var(--status-red);
		font-weight: 700;
	}

	.composer-reason,
	.formats-hint,
	.composer-error {
		margin: 0;
	}

	.selected-attachments {
		display: flex;
		flex-direction: column;
		gap: 4px;
		list-style: none;
		margin: 0;
		padding: 0;
	}

	.selected-attachment {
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

	.remove-file {
		margin-left: auto;
		border: none;
		background: none;
		color: var(--status-red);
		cursor: pointer;
		padding: 2px;
		display: inline-flex;
	}

	.selection-errors {
		margin: 0;
		padding-left: 18px;
		color: var(--status-red);
		font-family: var(--font-inter);
		font-size: 12px;
	}

	.composer-error {
		font-family: var(--font-inter);
		font-size: 12px;
		color: var(--status-red);
	}
</style>
