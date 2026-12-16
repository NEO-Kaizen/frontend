<script lang="ts">
	import InfoTip from './InfoTip.svelte';

	interface Props {
		label?: string;
		placeholder?: string;
		value?: string;
		required?: boolean;
		disabled?: boolean;
		readonly?: boolean;
		error?: string;
		dirty?: boolean;
		name?: string;
		id?: string;
		rows?: number;
		maxlength?: number;
		oninput?: () => void;
		// Texto de apoio/exemplo exibido abaixo do campo (não bloqueante).
		support?: string;
		// Conteúdo do tooltip (ícone "i") ao lado do rótulo.
		info?: string;
	}

	let {
		label = '',
		placeholder = '',
		value = $bindable(''),
		required = false,
		disabled = false,
		readonly = false,
		error = '',
		dirty = false,
		name,
		id,
		rows = 4,
		maxlength,
		oninput,
		support,
		info
	}: Props = $props();

	const uid = $props.id();
	const textareaId = $derived(id ?? uid);
	const supportId = $derived(`${textareaId}-support`);
	const errorId = $derived(`${textareaId}-error`);
	const describedBy = $derived(
		[support ? supportId : '', error ? errorId : ''].filter(Boolean).join(' ') || undefined
	);
</script>

<div class="textarea-field">
	{#if label || info}
		<div class="label-row">
			{#if label}
				<label for={textareaId}>{label}</label>
			{/if}
			{#if info}
				<InfoTip label={`Ajuda sobre ${label || 'este campo'}`} text={info} />
			{/if}
		</div>
	{/if}

	<div class="textarea-wrapper">
		<textarea
			id={textareaId}
			{name}
			{placeholder}
			{required}
			{disabled}
			{readonly}
			{rows}
			{maxlength}
			bind:value
			{oninput}
			aria-invalid={error ? true : undefined}
			aria-describedby={describedBy}
			class:error={Boolean(error)}
			class:dirty></textarea>

		{#if maxlength}
			<span class="char-counter" aria-hidden="true">
				{value.length}/{maxlength}
			</span>
		{/if}
	</div>

	{#if support}
		<p id={supportId} class="support-text">{support}</p>
	{/if}

	{#if error}
		<p id={errorId} class="error-message">
			{error}
		</p>
	{/if}
</div>

<style>
	.textarea-field {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		width: 100%;
	}

	.label-row {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);
		flex-wrap: wrap;
	}

	label {
		font: var(--label);
		color: var(--black);
	}

	.support-text {
		margin: 0;
		color: var(--text-support);
		font: var(--paragrafo);
		font-size: 13px;
		line-height: 1.4;
	}

	textarea {
		display: block;
		width: 100%;
		box-sizing: border-box;
		padding: var(--spacing-sm);
		border: var(--border-default);
		border-radius: var(--radius-sm);
		font: var(--paragrafo);
		background-color: var(--white);
		color: var(--text-color-primary);
		outline: none;
		transition: var(--transition-default);
		resize: vertical;
		min-height: 100px;
	}

	textarea::placeholder {
		color: var(--gray);
	}

	textarea:focus {
		border-color: var(--primary-color);
	}

	textarea:focus-visible {
		outline: 1px solid var(--secondary-color);
		outline-offset: 1px;
	}

	textarea.error {
		border-color: var(--status-red);
	}

	textarea.dirty {
		border-color: var(--status-green);
	}

	textarea:disabled {
		cursor: not-allowed;
		opacity: 0.6;
	}

	textarea:read-only {
		background-color: var(--background-color);
		cursor: default;
	}

	.textarea-wrapper {
		position: relative;
	}

	.char-counter {
		position: absolute;
		right: var(--spacing-sm);
		bottom: 8px;
		font-size: 12px;
		line-height: 1;
		color: var(--gray);
		pointer-events: none;
		background-color: var(--white);
		padding: 0 2px;
	}

	.error-message {
		position: absolute;
		top: 100%;
		left: 0;
		width: 100%;
		margin: 0;
		margin-top: 4px;
		color: var(--status-red);
		font: var(--label);
	}
</style>
