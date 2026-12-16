<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import type { SlaReportFileFormat } from '$lib/types/sla-report';

	interface Props {
		busy?: boolean;
		error?: string | null;
		onclose: () => void;
		onConfirm: (format: SlaReportFileFormat) => void;
	}

	let { busy = false, error = null, onclose, onConfirm }: Props = $props();

	const FORMAT_OPTIONS: { value: SlaReportFileFormat; title: string; description: string }[] = [
		{ value: 'csv', title: 'CSV', description: 'Arquivo de texto que abre em qualquer planilha.' },
		{ value: 'xlsx', title: 'Excel (XLSX)', description: 'Planilha no formato do Excel.' }
	];

	let format = $state<SlaReportFileFormat>('csv');

	function handleSubmit(event: SubmitEvent): void {
		event.preventDefault();
		onConfirm(format);
	}
</script>

<Modal title="Exportar relatório" trapFocus {onclose}>
	<form class="export-form" onsubmit={handleSubmit}>
		<p class="export-description">O arquivo usa os filtros aplicados na página.</p>

		<fieldset class="format-options" disabled={busy}>
			<legend>Formato do arquivo</legend>
			{#each FORMAT_OPTIONS as option (option.value)}
				<label class="format-option">
					<input type="radio" name="format" value={option.value} bind:group={format} />
					<span class="format-text">
						<span class="format-title">{option.title}</span>
						<span class="format-description">{option.description}</span>
					</span>
				</label>
			{/each}
		</fieldset>

		{#if error}
			<p class="export-error" role="alert">{error}</p>
		{/if}

		<div class="export-actions">
			<Button variant="outline-neutral" disabled={busy} onclick={onclose}>Cancelar</Button>
			<Button type="submit" variant="primary" loading={busy}>
				{busy ? 'Preparando' : 'Baixar'}
			</Button>
		</div>
	</form>
</Modal>

<style>
	.export-form {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
	}

	.export-description {
		margin: 0;
		color: var(--gray);
	}

	.format-options {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		margin: 0;
		padding: 0;
		border: none;
	}

	legend {
		margin-bottom: var(--spacing-sm);
		font: var(--label);
		color: var(--heading-color);
	}

	.format-option {
		display: flex;
		align-items: flex-start;
		gap: var(--spacing-sm);
		padding: 12px 14px;
		border: var(--border-default);
		border-radius: var(--radius-sm);
		cursor: pointer;
	}

	.format-option:has(input:checked) {
		border-color: var(--primary-color);
		background: var(--tint);
	}

	.format-option:has(input:focus-visible) {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.format-option input {
		margin-top: 3px;
		accent-color: var(--primary-color);
	}

	.format-text {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.format-title {
		font-weight: 600;
		color: var(--heading-color);
	}

	.format-description {
		font-size: 14px;
		color: var(--gray);
	}

	.export-error {
		margin: 0;
		padding: 10px 14px;
		border: 1px solid var(--status-red);
		border-radius: var(--radius-sm);
		background: var(--status-red-bg);
		color: var(--status-red);
		font-size: 14px;
		font-weight: 600;
	}

	.export-actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--spacing-sm);
	}
</style>
