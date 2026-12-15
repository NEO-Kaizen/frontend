<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { onMount, untrack } from 'svelte';
	import {
		createDefaultSlaPolicyDraft,
		loadSlaTimezones,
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
	let timezones = $state<string[]>([]);
	let timezonesLoading = $state(true);
	let timezonesError = $state<string | null>(null);

	onMount(() => {
		let cancelled = false;
		void loadSlaTimezones().then((result) => {
			if (cancelled) return;
			if (result.ok) timezones = result.data;
			else timezonesError = result.error.message;
			timezonesLoading = false;
		});
		return () => {
			cancelled = true;
		};
	});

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

<fieldset class="editor" disabled={readOnly}>
	<legend class="sr-only">Nova versão da política de SLA</legend>
	<section class="panel" aria-labelledby="{uid}-matrix-title">
		<header class="panel-header">
			<h3 class="panel-title" id="{uid}-matrix-title">Matriz de Metas por Prioridade</h3>
			<p class="panel-subtitle">Habilite as etapas e defina os prazos de SLA por prioridade</p>
		</header>

		<div class="table-wrap">
			<table class="matrix" aria-describedby={matrixErrorIds}>
				<caption class="sr-only">Metas em horas por etapa e prioridade</caption>
				<thead>
					<tr>
						<th scope="col">Etapa / contexto</th>
						{#each SLA_PRIORITIES as priority (priority)}
							<th scope="col" class="priority priority-{priority}">
								<span class="dot" aria-hidden="true"></span>
								{SLA_PRIORITY_LABELS[priority]}
							</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each SLA_ASSIGNMENT_CONTEXTS as context, contextIndex (context)}
						<tr>
							<th scope="row">
								<span class="stage-cell">
									{#if contextIndex === 0}
										<input
											type="checkbox"
											class="switch"
											checked={section.draft.slaEnabled.assignment}
											onchange={(e) => toggleStage('assignment', e.currentTarget.checked)}
											aria-label="Distribuição/atribuição"
											aria-describedby={togglesErrorIds}
										/>
									{/if}
									<span>{SLA_ASSIGNMENT_CONTEXT_LABELS[context]}</span>
								</span>
							</th>
							{#each SLA_PRIORITIES as priority (priority)}
								<td>
									<span class="num-field">
										<input
											class="num"
											type="number"
											min="0"
											step="0.25"
											value={section.draft.matrix.assignment[assignmentContextKey(context)][
												priority
											]}
											disabled={!section.draft.slaEnabled.assignment}
											oninput={(e) =>
												updateAssignmentMatrix(
													assignmentContextKey(context),
													priority,
													Number(e.currentTarget.value)
												)}
											aria-label={`${SLA_ASSIGNMENT_CONTEXT_LABELS[context]} ${SLA_PRIORITY_LABELS[priority]}`}
											aria-invalid={matrixErrorIds ? 'true' : undefined}
										/>
										<span class="unit" aria-hidden="true">h</span>
									</span>
								</td>
							{/each}
						</tr>
					{/each}
					{#each ['triage', 'mapping', 'homologation'] as const as stage (stage)}
						<tr>
							<th scope="row">
								<span class="stage-cell">
									<input
										type="checkbox"
										class="switch"
										checked={section.draft.slaEnabled[stage]}
										onchange={(e) => toggleStage(stage, e.currentTarget.checked)}
										aria-label={SLA_STAGE_LABELS[stage]}
										aria-describedby={togglesErrorIds}
									/>
									<span>{SLA_STAGE_LABELS[stage]}</span>
								</span>
							</th>
							{#each SLA_PRIORITIES as priority (priority)}
								<td>
									<span class="num-field">
										<input
											class="num"
											type="number"
											min="0"
											step="0.25"
											value={section.draft.matrix[stage][priority]}
											disabled={!section.draft.slaEnabled[stage]}
											oninput={(e) =>
												updateStageMatrix(stage, priority, Number(e.currentTarget.value))}
											aria-label={`${SLA_STAGE_LABELS[stage]} ${SLA_PRIORITY_LABELS[priority]}`}
											aria-invalid={matrixErrorIds ? 'true' : undefined}
										/>
										<span class="unit" aria-hidden="true">h</span>
									</span>
								</td>
							{/each}
						</tr>
					{/each}
					<tr class="dev-row">
						<th scope="row">
							<span class="stage-cell">
								<input
									type="checkbox"
									class="switch"
									checked={section.draft.slaEnabled.development}
									onchange={(e) => toggleStage('development', e.currentTarget.checked)}
									aria-label="Desenvolvimento"
									aria-describedby={togglesErrorIds}
								/>
								<span>Desenvolvimento</span>
							</span>
						</th>
						<td colspan="4">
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
										oninput={(e) => updateDev('minHours', Number(e.currentTarget.value))}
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
										oninput={(e) => updateDev('defaultHours', Number(e.currentTarget.value))}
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
										oninput={(e) => updateDev('maxHours', Number(e.currentTarget.value))}
										aria-describedby={developmentErrorIds
											? `${uid}-dev-hint ${developmentErrorIds}`
											: `${uid}-dev-hint`}
										aria-invalid={developmentErrorIds ? 'true' : undefined}
									/>
								</label>
							</div>
							<p class="hint" id="{uid}-dev-hint">Regra: mínimo &lt;= padrão &lt;= máximo.</p>
						</td>
					</tr>
				</tbody>
			</table>
		</div>
	</section>

	<section class="panel" aria-labelledby="{uid}-calendar-title" aria-describedby={calendarErrorIds}>
		<header class="panel-header">
			<h3 class="panel-title" id="{uid}-calendar-title">Calendário de Atendimento</h3>
		</header>
		<SlaCalendarEditor
			calendar={section.draft.calendar}
			disabled={readOnly}
			{timezones}
			{timezonesLoading}
			{timezonesError}
			onchange={(calendar) => {
				section.draft = { ...section.draft, calendar };
				draftCreated = false;
			}}
		/>
	</section>

	<section class="panel" aria-labelledby="{uid}-triggers-title" aria-describedby={triggersErrorIds}>
		<header class="panel-header">
			<h3 class="panel-title" id="{uid}-triggers-title">Gatilhos de Consumo</h3>
		</header>
		<SlaAlertRulesEditor
			triggers={section.draft.consumptionTriggers}
			enabled={section.draft.slaEnabled}
			disabled={readOnly}
			onchange={(triggers) => {
				section.draft = { ...section.draft, consumptionTriggers: triggers };
				draftCreated = false;
			}}
		/>
	</section>

	<section class="panel footer-panel" aria-labelledby="{uid}-actions-title">
		<h3 class="sr-only" id="{uid}-actions-title">Ações da versão</h3>
		<div class="field">
			<label class="label" for="{uid}-justification"
				>Justificativa <span aria-hidden="true">*</span></label
			>
			<textarea
				id="{uid}-justification"
				class="textarea"
				rows="2"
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

		<div class="footer-bottom">
			<div class="feedback" aria-live="polite">
				{#if invalid && validation.message}
					<p class="field-error">{validation.message}</p>
				{/if}
				{#if draftCreated}
					<p class="save-note">Versão criada como rascunho. Ative-a na lista de versões.</p>
				{/if}
				{#each Object.entries(saveFieldErrors).filter(([key]) => key !== 'justification') as [field, message] (field)}
					<p id="{uid}-error-{field}" class="field-error" role="alert">{message}</p>
				{/each}
			</div>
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
	</section>
</fieldset>

<style>
	.editor {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
		border: none;
		padding: 0;
		margin: 0;
		min-width: 0;
	}
	.panel {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		min-width: 0;
		padding: var(--spacing-md);
		border: 1px solid var(--white-gray);
		border-radius: var(--radius-sm);
		background: var(--white);
	}
	.panel-header {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 2px;
	}
	.panel-title {
		margin: 0;
		font: var(--h4);
		color: var(--text-color-primary);
	}
	.panel-subtitle,
	.hint {
		margin: 0;
		font-size: 12px;
		color: var(--gray);
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}
	.table-wrap {
		overflow-x: auto;
	}
	.matrix {
		width: 100%;
		border-collapse: collapse;
		min-width: 620px;
	}
	.matrix thead th {
		padding: var(--spacing-xs) var(--spacing-sm);
		font-size: 12px;
		font-weight: 500;
		color: var(--gray);
		text-align: left;
	}
	.matrix th,
	.matrix td {
		padding: 6px var(--spacing-sm);
		font-size: 14px;
		color: var(--text-color-primary);
		text-align: left;
		vertical-align: middle;
	}
	.matrix tbody th {
		width: 32%;
		font-weight: 400;
	}
	.matrix td {
		text-align: left;
	}
	.priority {
		white-space: nowrap;
	}
	.priority .dot {
		display: inline-block;
		width: 8px;
		height: 8px;
		margin-right: 6px;
		border-radius: 50%;
		background: var(--status-neutral);
		vertical-align: middle;
	}
	.priority-low .dot {
		background: var(--status-neutral);
	}
	.priority-medium .dot {
		background: var(--status-info);
	}
	.priority-high .dot {
		background: var(--status-warning);
	}
	.priority-critical .dot {
		background: var(--status-error);
	}
	.stage-cell {
		display: inline-flex;
		align-items: center;
		gap: var(--spacing-sm);
	}
	.switch {
		appearance: none;
		position: relative;
		flex: 0 0 36px;
		width: 36px;
		height: 24px;
		margin: 0;
		border: 1px solid var(--white-gray);
		border-radius: 999px;
		background: var(--white-gray);
		cursor: pointer;
		transition: var(--transition-default);
	}
	.switch::after {
		content: '';
		position: absolute;
		top: 2px;
		left: 2px;
		width: 18px;
		height: 18px;
		border-radius: 50%;
		background: var(--white);
		box-shadow: var(--regular-shadow);
		transition: var(--transition-default);
	}
	.switch:checked {
		border-color: var(--secondary-color);
		background: var(--secondary-color);
	}
	.switch:checked::after {
		transform: translateX(12px);
	}
	.switch:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}
	.switch:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}
	.num-field {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}
	.num {
		width: 80px;
		box-sizing: border-box;
		padding: 6px 8px;
		border: var(--border-default);
		border-radius: var(--radius-xs);
		font: var(--paragrafo);
		color: var(--text-color-primary);
		background: var(--white);
	}
	.unit {
		font-size: 12px;
		color: var(--gray);
	}
	.num:focus-visible,
	.textarea:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}
	.num:disabled {
		background: var(--white-gray);
		color: var(--gray);
		cursor: not-allowed;
	}
	.dev-row td {
		padding-top: var(--spacing-sm);
	}
	.dev-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 140px));
		gap: var(--spacing-md);
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
	}
	.label {
		font: var(--label);
		color: var(--text-color-primary);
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
	.footer-panel {
		flex-direction: column;
	}
	.footer-bottom {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--spacing-md);
		flex-wrap: wrap;
	}
	.feedback {
		display: flex;
		flex-direction: column;
		gap: 4px;
		flex: 1 1 240px;
	}
	.field-error {
		margin: 0;
		font-size: 13px;
		color: var(--status-red);
	}
	.save-note {
		margin: 0;
		font-size: 13px;
		color: var(--text-color-primary);
	}
	@media (max-width: 700px) {
		.dev-grid {
			grid-template-columns: 1fr;
		}
		.footer-bottom {
			align-items: stretch;
		}
	}
</style>
