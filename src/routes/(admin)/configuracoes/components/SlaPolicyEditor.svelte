<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { untrack } from 'svelte';
	import {
		createDefaultSlaPolicyDraft,
		saveSlaPolicyVersion,
		validateSlaPolicyDraft
	} from '$lib/config/sla-policy.service';
	import { SectionState } from '$lib/states/section.svelte';
	import type {
		SlaAssignmentContext,
		SlaMatrixValues,
		SlaPolicyDraft,
		SlaPolicyMatrix,
		SlaPolicyView,
		SlaPriority,
		SlaStageKey
	} from '$lib/types/sla-policy';
	import {
		SLA_ASSIGNMENT_CONTEXT_LABELS,
		SLA_ASSIGNMENT_CONTEXTS,
		SLA_PRIORITIES,
		SLA_PRIORITY_LABELS,
		SLA_STAGES,
		SLA_STAGE_LABELS
	} from '$lib/types/sla-policy';
	import { notifySectionSave } from '$lib/utils/feedback';
	import SectionActions from './SectionActions.svelte';
	import SlaAlertRulesEditor from './SlaAlertRulesEditor.svelte';
	import SlaCalendarEditor from './SlaCalendarEditor.svelte';

	interface Props {
		initial: SlaPolicyView | null;
		loadFailed?: boolean;
		readOnly?: boolean;
	}

	let { initial, loadFailed = false, readOnly = false }: Props = $props();

	const uid = $props.id();

	let saveFieldErrors = $state<Record<string, string>>({});
	let draftCreated = $state(false);

	const section = new SectionState<SlaPolicyDraft>(
		untrack(() => createDefaultSlaPolicyDraft(initial)),
		createDefaultSlaPolicyDraft(null),
		async (draft) => {
			const result = await saveSlaPolicyVersion($state.snapshot(draft));
			saveFieldErrors = result.ok ? {} : (result.error.fields ?? {});
			return result;
		}
	);

	const validation = $derived(validateSlaPolicyDraft($state.snapshot(section.draft)));
	const invalid = $derived(!validation.valid);

	function fieldErrorIds(...prefixes: string[]): string | undefined {
		const ids = Object.entries(saveFieldErrors)
			.filter(
				([field]) =>
					field !== 'justification' &&
					prefixes.some(
						(prefix) =>
							field === prefix || field.startsWith(`${prefix}.`) || field.startsWith(`${prefix}[`)
					)
			)
			.map(([field]) => `${uid}-error-${field}`);
		return ids.length > 0 ? ids.join(' ') : undefined;
	}

	const togglesErrorIds = $derived(fieldErrorIds('stages', 'slaEnabled'));
	const matrixErrorIds = $derived(fieldErrorIds('targets', 'matrix'));
	const developmentErrorIds = $derived(fieldErrorIds('development'));
	const calendarErrorIds = $derived(fieldErrorIds('calendar'));
	const triggersErrorIds = $derived(fieldErrorIds('consumptionTriggers'));

	function assignmentContextKey(context: SlaAssignmentContext): 'triage' | 'mapping' {
		return context === 'assignment_triage' ? 'triage' : 'mapping';
	}

	function updateAssignmentMatrix(
		context: 'triage' | 'mapping',
		priority: SlaPriority,
		value: number
	): void {
		if (!Number.isFinite(value) || value < 0) return;
		draftCreated = false;
		const matrix = structuredClone($state.snapshot(section.draft.matrix)) as SlaPolicyMatrix;
		matrix.assignment[context][priority] = value;
		section.draft = { ...section.draft, matrix };
	}

	function updateStageMatrix(
		stage: 'triage' | 'mapping' | 'homologation',
		priority: SlaPriority,
		value: number
	): void {
		if (!Number.isFinite(value) || value < 0) return;
		draftCreated = false;
		const matrix = structuredClone($state.snapshot(section.draft.matrix)) as SlaPolicyMatrix;
		matrix[stage][priority] = value;
		section.draft = { ...section.draft, matrix };
	}

	function updateDev(field: 'defaultHours' | 'minHours' | 'maxHours', value: number): void {
		if (!Number.isFinite(value)) return;
		draftCreated = false;
		section.draft = {
			...section.draft,
			development: { ...section.draft.development, [field]: value }
		};
	}

	function toggleStage(stage: SlaStageKey, enabled: boolean): void {
		draftCreated = false;
		const draft = structuredClone($state.snapshot(section.draft)) as SlaPolicyDraft;
		draft.slaEnabled[stage] = enabled;
		if (!enabled) {
			// Desligar zera a matriz visivelmente: sem meta ativa, o draft cru
			// continua válido e nada é descartado silenciosamente no salvamento.
			const zeroMatrix: SlaMatrixValues = { low: 0, medium: 0, high: 0, critical: 0 };
			if (stage === 'assignment') {
				draft.matrix.assignment.triage = { ...zeroMatrix };
				draft.matrix.assignment.mapping = { ...zeroMatrix };
			} else if (stage === 'triage' || stage === 'mapping' || stage === 'homologation') {
				draft.matrix[stage] = { ...zeroMatrix };
			}
		}
		section.draft = draft;
	}

	async function handleSave(): Promise<void> {
		if (readOnly || invalid) return;
		draftCreated = false;
		if (notifySectionSave(await section.save())) {
			draftCreated = true;
			await invalidateAll();
		}
	}
</script>

<div class="editor-actions">
	<SectionActions
		dirty={section.dirty}
		saving={section.saving}
		restorable={section.restorable}
		{invalid}
		{loadFailed}
		{readOnly}
		onSave={handleSave}
		onCancel={() => {
			section.reset();
			draftCreated = false;
		}}
		onRestoreDefaults={() => {
			section.restoreDefaults();
			draftCreated = false;
		}}
	/>
</div>

<fieldset class="editor" disabled={readOnly}>
	<legend class="legend">Nova versão</legend>

	<div class="field">
		<label class="label" for="{uid}-justification"
			>Justificativa <span aria-hidden="true">*</span></label
		>
		<textarea
			id="{uid}-justification"
			class="textarea"
			rows="3"
			maxlength="1000"
			required
			value={section.draft.justification}
			oninput={(e) => {
				section.draft = {
					...section.draft,
					justification: (e.currentTarget as HTMLTextAreaElement).value
				};
				if (saveFieldErrors.justification) {
					saveFieldErrors = Object.fromEntries(
						Object.entries(saveFieldErrors).filter(([key]) => key !== 'justification')
					);
				}
				draftCreated = false;
			}}
			placeholder="Descreva o motivo da nova versão"
			aria-invalid={saveFieldErrors.justification ? 'true' : undefined}
			aria-describedby={saveFieldErrors.justification ? `${uid}-justification-error` : undefined}
		></textarea>
		{#if saveFieldErrors.justification}
			<p id="{uid}-justification-error" class="field-error" role="alert">
				{saveFieldErrors.justification}
			</p>
		{/if}
	</div>

	<fieldset class="toggles" aria-describedby={togglesErrorIds}>
		<legend class="label">SLA habilitado por etapa</legend>
		<div class="toggle-grid">
			{#each SLA_STAGES as stage (stage)}
				<label class="toggle">
					<input
						type="checkbox"
						checked={section.draft.slaEnabled[stage]}
						onchange={(e) => toggleStage(stage, (e.currentTarget as HTMLInputElement).checked)}
						aria-invalid={togglesErrorIds ? 'true' : undefined}
					/>
					<span>{SLA_STAGE_LABELS[stage]}</span>
				</label>
			{/each}
		</div>
	</fieldset>

	<div class="matrix-block">
		<p class="label">Matriz de metas (horas úteis)</p>
		<div class="table-wrap">
			<table class="matrix" aria-describedby={matrixErrorIds}>
				<thead>
					<tr>
						<th scope="col">Etapa / contexto</th>
						{#each SLA_PRIORITIES as priority (priority)}
							<th scope="col">{SLA_PRIORITY_LABELS[priority]}</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each SLA_ASSIGNMENT_CONTEXTS as context (context)}
						<tr>
							<th scope="row">{SLA_ASSIGNMENT_CONTEXT_LABELS[context]}</th>
							{#each SLA_PRIORITIES as priority (priority)}
								<td>
									<input
										class="num"
										type="number"
										min="0"
										step="0.25"
										value={section.draft.matrix.assignment[assignmentContextKey(context)][priority]}
										disabled={!section.draft.slaEnabled.assignment}
										oninput={(e) =>
											updateAssignmentMatrix(
												assignmentContextKey(context),
												priority,
												Number((e.currentTarget as HTMLInputElement).value)
											)}
										aria-label={`${SLA_ASSIGNMENT_CONTEXT_LABELS[context]} ${SLA_PRIORITY_LABELS[priority]}`}
										aria-invalid={matrixErrorIds ? 'true' : undefined}
									/>
								</td>
							{/each}
						</tr>
					{/each}
					{#each ['triage', 'mapping', 'homologation'] as const as stage (stage)}
						<tr>
							<th scope="row">{SLA_STAGE_LABELS[stage]}</th>
							{#each SLA_PRIORITIES as priority (priority)}
								<td>
									<input
										class="num"
										type="number"
										min="0"
										step="0.25"
										value={section.draft.matrix[stage][priority]}
										disabled={!section.draft.slaEnabled[stage]}
										oninput={(e) =>
											updateStageMatrix(
												stage,
												priority,
												Number((e.currentTarget as HTMLInputElement).value)
											)}
										aria-label={`${SLA_STAGE_LABELS[stage]} ${SLA_PRIORITY_LABELS[priority]}`}
										aria-invalid={matrixErrorIds ? 'true' : undefined}
									/>
								</td>
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</div>

	<div class="dev-block">
		<p class="label">Desenvolvimento (prazo manual)</p>
		<div class="dev-grid">
			<label class="field">
				<span class="label">Mínimo (h)</span>
				<input
					class="num"
					type="number"
					min="4"
					max="160"
					step="1"
					value={section.draft.development.minHours}
					disabled={!section.draft.slaEnabled.development}
					oninput={(e) =>
						updateDev('minHours', Number((e.currentTarget as HTMLInputElement).value))}
					aria-describedby={developmentErrorIds
						? `${uid}-dev-hint ${developmentErrorIds}`
						: `${uid}-dev-hint`}
					aria-invalid={developmentErrorIds ? 'true' : undefined}
				/>
			</label>
			<label class="field">
				<span class="label">Padrão (h)</span>
				<input
					class="num"
					type="number"
					min="4"
					max="160"
					step="1"
					value={section.draft.development.defaultHours}
					disabled={!section.draft.slaEnabled.development}
					oninput={(e) =>
						updateDev('defaultHours', Number((e.currentTarget as HTMLInputElement).value))}
					aria-describedby={developmentErrorIds
						? `${uid}-dev-hint ${developmentErrorIds}`
						: `${uid}-dev-hint`}
					aria-invalid={developmentErrorIds ? 'true' : undefined}
				/>
			</label>
			<label class="field">
				<span class="label">Máximo (h)</span>
				<input
					class="num"
					type="number"
					min="4"
					max="160"
					step="1"
					value={section.draft.development.maxHours}
					disabled={!section.draft.slaEnabled.development}
					oninput={(e) =>
						updateDev('maxHours', Number((e.currentTarget as HTMLInputElement).value))}
					aria-describedby={developmentErrorIds
						? `${uid}-dev-hint ${developmentErrorIds}`
						: `${uid}-dev-hint`}
					aria-invalid={developmentErrorIds ? 'true' : undefined}
				/>
			</label>
		</div>
		<p class="hint" id="{uid}-dev-hint">
			Padrão 40h, mínimo 4h e máximo 160h. Regra: mínimo &lt;= padrão &lt;= máximo.
		</p>
	</div>

	<div
		class="subeditor"
		aria-describedby={calendarErrorIds}
		aria-invalid={calendarErrorIds ? 'true' : undefined}
	>
		<p class="label">Calendário de atendimento</p>
		<SlaCalendarEditor
			calendar={section.draft.calendar}
			disabled={readOnly}
			onchange={(calendar) => {
				section.draft = { ...section.draft, calendar };
				draftCreated = false;
			}}
		/>
	</div>

	<div
		class="subeditor"
		aria-describedby={triggersErrorIds}
		aria-invalid={triggersErrorIds ? 'true' : undefined}
	>
		<p class="label">Gatilhos de consumo</p>
		<SlaAlertRulesEditor
			triggers={section.draft.consumptionTriggers}
			enabled={section.draft.slaEnabled}
			disabled={readOnly}
			onchange={(triggers) => {
				section.draft = { ...section.draft, consumptionTriggers: triggers };
				draftCreated = false;
			}}
		/>
	</div>

	<div aria-live="polite">
		{#if invalid && validation.message}
			<p class="field-error">{validation.message}</p>
		{/if}
	</div>

	{#each Object.entries(saveFieldErrors).filter(([key]) => key !== 'justification') as [field, message] (field)}
		<p id="{uid}-error-{field}" class="field-error" role="alert">{message}</p>
	{/each}

	<div aria-live="polite">
		{#if draftCreated}
			<p class="save-note">Versão criada como rascunho. Ative-a na lista de versões.</p>
		{/if}
	</div>
</fieldset>

<style>
	.editor-actions {
		display: flex;
		justify-content: flex-end;
	}
	.editor {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-lg);
		border: none;
		padding: 0;
		margin: 0;
		min-width: 0;
	}
	.legend {
		font: var(--label);
		color: var(--text-color-primary);
		padding: 0;
		margin-bottom: var(--spacing-sm);
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
	}
	.label {
		font: var(--label);
		color: var(--text-color-primary);
		margin: 0;
	}
	.textarea {
		width: 100%;
		box-sizing: border-box;
		padding: var(--spacing-sm) var(--spacing-md);
		border: var(--border-default);
		border-radius: var(--radius-sm);
		font: var(--paragrafo);
		color: var(--text-color-primary);
		background: var(--white);
		resize: vertical;
	}
	.textarea:focus-visible,
	.num:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}
	.toggles {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		border: none;
		padding: 0;
		margin: 0;
		min-width: 0;
	}
	.toggle-grid {
		display: flex;
		flex-wrap: wrap;
		gap: var(--spacing-md);
	}
	.toggle {
		display: flex;
		align-items: center;
		gap: var(--spacing-xs);
		font-size: 14px;
		color: var(--text-color-primary);
	}
	.table-wrap {
		overflow-x: auto;
	}
	.matrix {
		width: 100%;
		border-collapse: collapse;
		min-width: 720px;
	}
	.matrix th,
	.matrix td {
		border-bottom: 1px solid var(--white-gray);
		padding: var(--spacing-sm);
		text-align: left;
		font-size: 14px;
		color: var(--text-color-primary);
		vertical-align: middle;
	}
	.matrix th {
		font: var(--label);
		color: var(--gray);
	}
	.num {
		width: 100%;
		min-width: 88px;
		box-sizing: border-box;
		padding: 8px 10px;
		border: var(--border-default);
		border-radius: var(--radius-sm);
		font: var(--paragrafo);
		color: var(--text-color-primary);
		background: var(--white);
	}
	.num:disabled {
		background: var(--white-gray);
		color: var(--gray);
		cursor: not-allowed;
	}
	.dev-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 160px));
		gap: var(--spacing-md);
	}
	.subeditor {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		padding-top: var(--spacing-md);
		border-top: 1px solid var(--white-gray);
	}
	.hint,
	.field-error,
	.save-note {
		margin: 0;
		font-size: 13px;
	}
	.hint {
		color: var(--gray);
	}
	.field-error {
		color: var(--status-red);
	}
	.save-note {
		color: var(--text-color-primary);
	}
	@media (max-width: 900px) {
		.dev-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
