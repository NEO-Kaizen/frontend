<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Input from '$lib/components/Input.svelte';
	import Select from '$lib/components/Select.svelte';
	import { PRESET_NAME_MAX_LENGTH } from '$lib/services/export-validation.service';
	import type { ExportPreset } from '$lib/types/export';

	interface Props {
		presets: readonly ExportPreset[];
		isLoadingPresets: boolean;
		presetsError: string;
		presetChoice: string;
		selectedPresetId: number | null;
		presetName: string;
		isSavingPreset: boolean;
		isDeletingPreset: boolean;
		onRetryLoad: () => void;
		onApplyPreset: () => void;
		onRequestDelete: () => void;
		onSavePreset: (event: SubmitEvent) => void;
	}

	let {
		presets,
		isLoadingPresets,
		presetsError,
		presetChoice = $bindable('none'),
		selectedPresetId,
		presetName = $bindable(''),
		isSavingPreset,
		isDeletingPreset,
		onRetryLoad,
		onApplyPreset,
		onRequestDelete,
		onSavePreset
	}: Props = $props();

	const presetOptions = $derived([
		{ value: 'none', label: presets.length > 0 ? 'Nenhum preset' : 'Nenhum preset salvo' },
		...presets.map((preset) => ({ value: String(preset.id), label: preset.name }))
	]);
</script>

{#if isLoadingPresets}
	<p class="hint" role="status">Carregando presets...</p>
{:else if presetsError}
	<div class="preset-error">
		<p class="form-error" role="alert">{presetsError}</p>
		<Button variant="outline" onclick={onRetryLoad}>Tentar novamente</Button>
	</div>
{:else}
	<div class="preset-row">
		<div class="preset-select">
			<Select
				label="Preset"
				bind:value={presetChoice}
				options={presetOptions}
				onchange={onApplyPreset}
			/>
		</div>

		{#if selectedPresetId !== null}
			<Button variant="outline-neutral" disabled={isDeletingPreset} onclick={onRequestDelete}>
				<Icon iconName="delete" />
				Excluir
			</Button>
		{/if}
	</div>

	<form class="preset-save" onsubmit={onSavePreset}>
		<Input
			label="Salvar configuração atual como preset"
			placeholder="Nome do preset"
			maxlength={PRESET_NAME_MAX_LENGTH}
			bind:value={presetName}
		/>
		<Button type="submit" variant="outline" loading={isSavingPreset}>Salvar preset</Button>
	</form>
{/if}

<style>
	.hint {
		margin: 0;
		font: var(--label);
		color: var(--gray);
	}

	.preset-row {
		display: flex;
		align-items: flex-end;
		gap: var(--spacing-md);
	}

	.preset-select {
		flex: 1;
		min-width: 0;
	}

	.preset-save {
		display: flex;
		align-items: flex-end;
		gap: var(--spacing-md);
	}

	.preset-save :global(.input-field) {
		flex: 1;
	}

	.preset-error {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--spacing-sm);
	}

	.form-error {
		margin: 0;
		font: var(--label);
		color: var(--status-red);
	}

	@media (max-width: 640px) {
		.preset-row,
		.preset-save {
			flex-direction: column;
			align-items: stretch;
		}

		.preset-save :global(button) {
			width: 100%;
		}
	}
</style>
