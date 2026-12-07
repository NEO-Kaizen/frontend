<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { formatConversationBytes, type MessageDraft } from '$lib/services/conversation.service';
	import {
		CONVERSATION_MAX_MESSAGE_LENGTH,
		CONVERSATION_MAX_REFERENCES,
		type ConversationMessage,
		type ConversationReference,
		type ConversationReferenceRequest
	} from '$lib/types/conversation';
	import {
		CONVERSATION_ACCEPT_ATTRIBUTE,
		CONVERSATION_FORMATS_LABEL,
		CONVERSATION_MAX_ATTACHMENTS
	} from '$lib/constants/conversation-files';
	import { resolveConversationFileMime } from '$lib/utils/conversation-file';
	import {
		findReference,
		referenceKey,
		toReferenceRequest
	} from '$lib/services/conversation.service';
	import { validateConversationAttachmentSelection } from '$lib/services/conversation-attachments';
	import type { Result } from '$lib/types/result';

	interface Props {
		disabled?: boolean;
		disabledReason?: string;
		isSending?: boolean;
		placeholder?: string;
		catalog?: ConversationReference[];
		onSend?: (draft: MessageDraft) => Promise<Result<ConversationMessage>>;
		onTyping?: () => void;
	}

	let {
		disabled = false,
		disabledReason = '',
		isSending = false,
		placeholder = 'Use # para referenciar detalhes da solicitação.',
		catalog = [],
		onSend,
		onTyping
	}: Props = $props();

	let content = $state('');
	let attachments = $state<File[]>([]);
	let references = $state<ConversationReferenceRequest[]>([]);
	let selectionErrors = $state<{ fileName: string; message: string }[]>([]);
	let localError = $state<string | null>(null);
	let textarea = $state<HTMLTextAreaElement | null>(null);
	let fileInput = $state<HTMLInputElement | null>(null);
	let pickerOpen = $state(false);
	let referenceQuery = $state('');
	let highlightedIndex = $state(0);
	let hashStart = $state(0);
	let hashEnd = $state(0);

	const remaining = $derived(CONVERSATION_MAX_MESSAGE_LENGTH - content.length);
	const totalBytes = $derived(attachments.reduce((sum, file) => sum + file.size, 0));
	const canSend = $derived(
		!disabled && !isSending && (content.trim().length > 0 || attachments.length > 0)
	);
	const errorMessage = $derived(localError);
	const remainingSlots = $derived(CONVERSATION_MAX_ATTACHMENTS - attachments.length);
	const selectedReferenceKeys = $derived(new Set(references.map(referenceKey)));
	const filteredCatalog = $derived.by(() => {
		const query = referenceQuery.trim().toLowerCase();

		return catalog
			.filter((reference) => reference.available)
			.map((reference) => ({
				reference,
				rank: query && reference.name.toLowerCase().includes(query) ? 0 : 1
			}))
			.filter(
				(entry) =>
					!query || entry.rank === 0 || (entry.reference.value ?? '').toLowerCase().includes(query)
			)
			.sort((a, b) => a.rank - b.rank)
			.slice(0, 8)
			.map((entry) => entry.reference);
	});

	function handleInput(): void {
		localError = null;
		onTyping?.();
		detectReferenceTrigger();
	}

	function detectReferenceTrigger(): void {
		const cursor = textarea?.selectionStart ?? content.length;
		const beforeCursor = content.slice(0, cursor);
		const match = /#([^\s#]*)$/.exec(beforeCursor);

		if (!match) {
			pickerOpen = false;
			return;
		}

		hashStart = cursor - match[0].length;
		hashEnd = cursor;
		referenceQuery = match[1] ?? '';
		highlightedIndex = 0;
		pickerOpen = true;
	}

	function selectReference(reference: ConversationReference): void {
		const request = toReferenceRequest(reference);
		const key = referenceKey(request);

		if (!selectedReferenceKeys.has(key)) {
			if (references.length >= CONVERSATION_MAX_REFERENCES) {
				localError = `Use no máximo ${CONVERSATION_MAX_REFERENCES} Referências por Mensagem.`;
				return;
			}
			references = [...references, request];
		}

		// Remove o `#consulta` que abriu o seletor e reposiciona o cursor.
		const before = content.slice(0, hashStart);
		const after = content.slice(hashEnd);
		content = `${before}${after}`;
		pickerOpen = false;
		referenceQuery = '';

		void Promise.resolve().then(() => {
			textarea?.focus();
			const position = before.length;
			textarea?.setSelectionRange(position, position);
		});
	}

	function removeReference(reference: ConversationReferenceRequest): void {
		references = references.filter(
			(candidate) =>
				!(candidate.type === reference.type && candidate.targetId === reference.targetId)
		);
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
			references,
			attachments
		});

		if (result.ok) {
			content = '';
			attachments = [];
			references = [];
			selectionErrors = [];
			pickerOpen = false;
			textarea?.focus();
			return;
		}

		localError = result.error.message;
	}

	function handleKeydown(event: KeyboardEvent): void {
		if (pickerOpen) {
			if (event.key === 'Escape') {
				event.preventDefault();
				pickerOpen = false;
				return;
			}
			if (filteredCatalog.length > 0) {
				if (event.key === 'ArrowDown') {
					event.preventDefault();
					highlightedIndex = (highlightedIndex + 1) % filteredCatalog.length;
					return;
				}
				if (event.key === 'ArrowUp') {
					event.preventDefault();
					highlightedIndex =
						(highlightedIndex - 1 + filteredCatalog.length) % filteredCatalog.length;
					return;
				}
				if (event.key === 'Enter') {
					event.preventDefault();
					const reference = filteredCatalog[highlightedIndex];
					if (reference) selectReference(reference);
					return;
				}
			}
		}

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
	<div class="composer-input">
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
			role="combobox"
			aria-haspopup="listbox"
			aria-expanded={pickerOpen}
			aria-controls={pickerOpen ? 'conversation-reference-list' : undefined}
			aria-describedby={disabled && disabledReason ? 'conversation-composer-reason' : undefined}
			aria-autocomplete="list"
			aria-activedescendant={pickerOpen && filteredCatalog[highlightedIndex]
				? `conversation-reference-${highlightedIndex}`
				: undefined}></textarea>

		{#if pickerOpen && !disabled}
			<div
				class="reference-picker"
				id="conversation-reference-list"
				role="listbox"
				aria-label="Referências da solicitação"
			>
				{#if filteredCatalog.length === 0}
					<p class="reference-empty">Nenhum detalhe encontrado para “{referenceQuery}”.</p>
				{:else}
					{#each filteredCatalog as reference, index (referenceKey(reference))}
						<button
							type="button"
							id={`conversation-reference-${index}`}
							role="option"
							aria-selected={index === highlightedIndex}
							class="reference-option"
							class:highlighted={index === highlightedIndex}
							onmousedown={(event) => {
								event.preventDefault();
								selectReference(reference);
							}}
						>
							<span class="reference-option-name"># {reference.name}</span>
							{#if reference.value}
								<span class="reference-option-value">{reference.value}</span>
							{/if}
						</button>
					{/each}
				{/if}
			</div>
		{/if}
	</div>

	{#if disabled && disabledReason}
		<p id="conversation-composer-reason" class="composer-reason">{disabledReason}</p>
	{/if}

	{#if references.length > 0}
		<ul class="selected-references" aria-label="Referências selecionadas">
			{#each references as reference (referenceKey(reference))}
				{@const catalogItem = findReference(catalog, reference)}
				<li class="selected-reference">
					<span># {catalogItem?.name ?? reference.targetId}</span>
					{#if catalogItem?.value}
						<span class="selected-reference-value">{catalogItem.value}</span>
					{/if}
					<button
						type="button"
						class="remove-reference"
						onclick={() => removeReference(reference)}
						aria-label={`Remover referência ${catalogItem?.name ?? reference.targetId}`}
					>
						<Icon iconName="close" iconSize="sm" />
					</button>
				</li>
			{/each}
		</ul>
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

	.composer-input {
		position: relative;
	}

	.reference-picker {
		position: absolute;
		z-index: 20;
		left: 0;
		right: 0;
		bottom: calc(100% + 4px);
		max-height: 220px;
		overflow-y: auto;
		padding: 4px;
		border: 1px solid var(--border-color);
		border-radius: var(--radius-sm);
		background: var(--white);
		box-shadow: var(--regular-shadow);
	}

	.reference-option {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
		width: 100%;
		border: none;
		background: none;
		border-radius: var(--radius-sm);
		padding: 7px 8px;
		font-family: var(--font-inter);
		font-size: 13px;
		text-align: left;
		cursor: pointer;
		color: var(--black);
	}

	.reference-option.highlighted,
	.reference-option:hover {
		background: var(--tint);
	}

	.reference-option-name {
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.reference-option-value {
		color: var(--gray);
		font-size: 11px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		max-width: 45%;
	}

	.reference-empty {
		margin: 0;
		padding: 8px;
		font-family: var(--font-inter);
		font-size: 12px;
		color: var(--gray);
	}

	.selected-references {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		list-style: none;
		margin: 0;
		padding: 0;
	}

	.selected-reference {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 3px 6px 3px 9px;
		border: 1px solid var(--border-color);
		border-radius: 999px;
		background: var(--surface);
		color: var(--secondary-color);
		font-family: var(--font-inter);
		font-size: 12px;
	}

	.selected-reference-value {
		color: var(--gray);
		font-size: 11px;
		max-width: 160px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.remove-reference {
		display: inline-flex;
		border: none;
		background: none;
		color: var(--gray);
		cursor: pointer;
		padding: 0;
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
