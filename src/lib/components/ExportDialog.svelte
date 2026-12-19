<script lang="ts">
	import { onMount, untrack } from 'svelte';

	import Button from '$lib/components/Button.svelte';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Input from '$lib/components/Input.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import Select from '$lib/components/Select.svelte';
	import ExportPresetsSection from '$lib/components/ExportPresetsSection.svelte';
	import {
		createExportPreset,
		deleteExportPreset,
		listExportPresets
	} from '$lib/services/export-presets.service';
	import {
		validateExportSelection,
		validatePresetDraft
	} from '$lib/services/export-validation.service';
	import type {
		ExportDownload,
		ExportFilterField,
		ExportPreset,
		ExportResource,
		ExportSelection
	} from '$lib/types/export';
	import type { Result } from '$lib/types/result';
	import { startDownload } from '$lib/utils/download';
	import { getExportFields } from '$lib/constants/export-fields';
	import { getVisibleExportFields } from '$lib/services/export-fields.service';

	interface Props {
		resource: ExportResource;
		canViewSensitiveFields: boolean;
		filterFields: readonly ExportFilterField[];
		initialFilters?: Record<string, string>;
		onExport: (selection: ExportSelection) => Promise<Result<ExportDownload>>;
		onclose: () => void;
	}

	let {
		resource,
		canViewSensitiveFields,
		filterFields,
		initialFilters = {},
		onExport,
		onclose
	}: Props = $props();

	const visibleFields = $derived(getVisibleExportFields(resource, canViewSensitiveFields));
	const hiddenSensitiveFields = $derived(
		canViewSensitiveFields ? [] : getExportFields(resource).filter((field) => field.sensitive)
	);

	// Snapshot dos props na abertura do modal: o formulário é local e não deve
	// reagir a mudanças externas enquanto está aberto.
	let filterValues = $state<Record<string, string>>(
		untrack(() =>
			Object.fromEntries(filterFields.map((field) => [field.key, initialFilters[field.key] ?? '']))
		)
	);
	let selectedFields = $state<string[]>(
		untrack(() =>
			getVisibleExportFields(resource, canViewSensitiveFields).map((field) => field.key)
		)
	);

	let presets = $state<ExportPreset[]>([]);
	let isLoadingPresets = $state(true);
	let presetsError = $state('');
	let presetChoice = $state('none');
	let selectedPresetId = $state<number | null>(null);
	let presetName = $state('');
	let isSavingPreset = $state(false);
	let isDeleteConfirmOpen = $state(false);
	let isDeletingPreset = $state(false);

	let isExporting = $state(false);
	let formError = $state('');

	const selectedPresetName = $derived(
		presets.find((preset) => preset.id === selectedPresetId)?.name ?? ''
	);

	onMount(() => {
		void loadPresets();
	});

	async function loadPresets(): Promise<void> {
		isLoadingPresets = true;
		presetsError = '';

		const result = await listExportPresets(resource);
		isLoadingPresets = false;

		if (!result.ok) {
			presetsError = result.error.message;
			return;
		}

		presets = result.data;
	}

	function clearAppliedPreset(): void {
		if (selectedPresetId === null && presetChoice === 'none') return;
		selectedPresetId = null;
		presetChoice = 'none';
	}

	function collectFilters(): Record<string, string> {
		const filters: Record<string, string> = {};

		for (const field of filterFields) {
			const value = filterValues[field.key]?.trim();

			if (value && value !== 'all') {
				filters[field.key] = value;
			}
		}

		return filters;
	}

	function applyPreset(): void {
		if (presetChoice === 'none') {
			selectedPresetId = null;
			return;
		}

		const preset = presets.find((item) => item.id === Number(presetChoice));

		if (!preset) {
			selectedPresetId = null;
			return;
		}

		formError = '';
		selectedPresetId = preset.id;

		const nextFilters: Record<string, string> = { ...filterValues };

		for (const field of filterFields) {
			const raw = preset.config.filters?.[field.key];
			nextFilters[field.key] = raw === undefined || raw === null ? '' : String(raw);
		}

		filterValues = nextFilters;

		const allowed = new Set(visibleFields.map((field) => field.key));
		const presetFields = (preset.config.fields ?? []).filter((key) => allowed.has(key));

		selectedFields =
			presetFields.length > 0 ? presetFields : visibleFields.map((field) => field.key);
	}

	function toggleField(key: string, checked: boolean): void {
		clearAppliedPreset();
		selectedFields = checked
			? [...selectedFields, key]
			: selectedFields.filter((item) => item !== key);
	}

	function selectAllFields(): void {
		clearAppliedPreset();
		selectedFields = visibleFields.map((field) => field.key);
	}

	function clearFields(): void {
		clearAppliedPreset();
		selectedFields = [];
	}

	async function handleSavePreset(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		formError = '';

		const validationError = validatePresetDraft({ name: presetName, fields: selectedFields });
		if (validationError) {
			formError = validationError;
			return;
		}

		isSavingPreset = true;
		const result = await createExportPreset({
			resource,
			name: presetName,
			config: { filters: collectFilters(), fields: [...selectedFields] }
		});
		isSavingPreset = false;

		if (!result.ok) {
			formError = result.error.message;
			return;
		}

		presets = [...presets, result.data].sort((a, b) => a.name.localeCompare(b.name));
		presetName = '';
		presetChoice = String(result.data.id);
		selectedPresetId = result.data.id;
	}

	async function confirmDeletePreset(): Promise<void> {
		if (selectedPresetId === null) return;

		isDeleteConfirmOpen = false;
		isDeletingPreset = true;
		const result = await deleteExportPreset(selectedPresetId);
		isDeletingPreset = false;

		if (!result.ok) {
			formError = result.error.message;
			return;
		}

		presets = presets.filter((preset) => preset.id !== selectedPresetId);
		selectedPresetId = null;
		presetChoice = 'none';
	}

	async function handleExport(): Promise<void> {
		formError = '';

		const validationError = validateExportSelection(selectedFields);
		if (validationError) {
			formError = validationError;
			return;
		}

		isExporting = true;
		const result = await onExport({
			filters: collectFilters(),
			fields: [...selectedFields],
			presetId: selectedPresetId ?? undefined
		});
		isExporting = false;

		if (!result.ok) {
			formError = result.error.message;
			return;
		}

		startDownload(result.data.blob, result.data.filename);
		onclose();
	}
</script>

<Modal title="Exportar Excel" size="lg" {onclose} trapFocus>
	<div class="export-dialog">
		<section class="section">
			<h4>Filtros</h4>
			<div class="filter-grid">
				{#each filterFields as field (field.key)}
					{#if field.kind === 'select'}
						<Select
							label={field.label}
							bind:value={filterValues[field.key]}
							options={[...(field.options ?? [])]}
							onchange={clearAppliedPreset}
						/>
					{:else if field.kind === 'date'}
						<Input
							type="date"
							label={field.label}
							bind:value={filterValues[field.key]}
							onchange={clearAppliedPreset}
						/>
					{:else}
						<Input
							label={field.label}
							placeholder={field.placeholder ?? ''}
							maxlength={field.maxlength}
							bind:value={filterValues[field.key]}
							oninput={clearAppliedPreset}
						/>
					{/if}
				{/each}
			</div>
		</section>

		<section class="section">
			<div class="section-head">
				<h4>Campos</h4>
				<div class="section-actions">
					<button type="button" class="link-button" onclick={selectAllFields}>Marcar todos</button>
					<button type="button" class="link-button" onclick={clearFields}>Limpar</button>
				</div>
			</div>

			{#if hiddenSensitiveFields.length > 0}
				<p class="hint">
					Campos sensíveis ({hiddenSensitiveFields.map((field) => field.label).join(', ')}) não são
					disponibilizados para o seu perfil.
				</p>
			{/if}

			<div class="field-grid">
				{#each visibleFields as field (field.key)}
					<label class="field-option">
						<input
							type="checkbox"
							checked={selectedFields.includes(field.key)}
							onchange={(event) => toggleField(field.key, event.currentTarget.checked)}
						/>
						<span>{field.label}</span>
					</label>
				{/each}
			</div>
		</section>

		<section class="section">
			<h4>Presets salvos</h4>
			<ExportPresetsSection
				{presets}
				{isLoadingPresets}
				{presetsError}
				bind:presetChoice
				{selectedPresetId}
				bind:presetName
				{isSavingPreset}
				{isDeletingPreset}
				onRetryLoad={() => void loadPresets()}
				onApplyPreset={applyPreset}
				onRequestDelete={() => (isDeleteConfirmOpen = true)}
				onSavePreset={handleSavePreset}
			/>
		</section>

		<footer class="actions">
			{#if formError}
				<p class="form-error" role="alert">{formError}</p>
			{/if}

			<div class="buttons">
				<Button variant="outline-neutral" onclick={onclose} disabled={isExporting}>Cancelar</Button>
				<Button
					variant="primary"
					loading={isExporting}
					disabled={selectedFields.length === 0}
					onclick={() => void handleExport()}
				>
					{#if !isExporting}
						<Icon iconName="download" />
					{/if}
					{isExporting ? 'Gerando Excel' : 'Exportar Excel'}
				</Button>
			</div>
		</footer>
	</div>
</Modal>

<ConfirmDialog
	open={isDeleteConfirmOpen}
	title="Excluir preset"
	description={`Deseja excluir o preset "${selectedPresetName}"?`}
	confirmLabel="Excluir"
	onConfirm={() => void confirmDeletePreset()}
	onClose={() => (isDeleteConfirmOpen = false)}
/>

<style>
	.export-dialog {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-lg);
	}

	.section {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
	}

	.section h4 {
		margin: 0;
		font: var(--label);
		color: var(--heading-color);
	}

	.section-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--spacing-sm);
	}

	.section-actions {
		display: flex;
		gap: var(--spacing-md);
	}

	.link-button {
		padding: 0;
		border: none;
		background: none;
		color: var(--primary-color);
		font: var(--label);
		cursor: pointer;
	}

	.link-button:hover {
		text-decoration: underline;
	}

	.link-button:focus-visible {
		outline: 1px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.filter-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--spacing-md);
	}

	.field-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--spacing-sm) var(--spacing-md);
	}

	.field-option {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);
		font: var(--paragrafo);
		color: var(--text-color-primary);
		cursor: pointer;
	}

	.field-option input {
		width: 16px;
		height: 16px;
		accent-color: var(--primary-color);
		cursor: pointer;
	}

	.field-option input:focus-visible {
		outline: 1px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.hint {
		margin: 0;
		font: var(--label);
		color: var(--gray);
	}

	.form-error {
		margin: 0;
		font: var(--label);
		color: var(--status-red);
	}

	.actions {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		padding-top: var(--spacing-md);
		border-top: var(--border-default);
	}

	.buttons {
		display: flex;
		justify-content: flex-end;
		gap: var(--spacing-md);
	}

	@media (max-width: 640px) {
		.filter-grid,
		.field-grid {
			grid-template-columns: 1fr;
		}

		.buttons {
			flex-direction: column-reverse;
		}

		.buttons :global(button) {
			width: 100%;
		}
	}
</style>
