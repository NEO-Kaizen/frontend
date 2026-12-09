<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import InfoTip from '$lib/components/InfoTip.svelte';
	import {
		createDefaultSlaPolicyDraft,
		saveSlaPolicyVersion,
		validateSlaPolicyDraft
	} from '$lib/config/sla-policy.service';
	import { has } from '$lib/services/access.service';
	import { SectionState } from '$lib/states/section.svelte';
	import type { SlaPolicyDraft, SlaPolicyLoadError, SlaPolicyVersion } from '$lib/types/sla-policy';
	import {
		SLA_ASSIGNMENT_CONTEXT_LABELS,
		SLA_ASSIGNMENT_CONTEXTS,
		SLA_PRIORITY_LABELS,
		SLA_PRIORITIES
	} from '$lib/types/sla-policy';
	import { notifySectionSave } from '$lib/utils/feedback';
	import SectionActions from './SectionActions.svelte';
	import SettingsCard from './SettingsCard.svelte';

	interface Props {
		initial: SlaPolicyVersion | null;
		loadError: SlaPolicyLoadError | null;
	}

	let { initial, loadError }: Props = $props();

	const section = new SectionState<SlaPolicyDraft>(
		untrack(() => createDefaultSlaPolicyDraft(initial)),
		createDefaultSlaPolicyDraft(null),
		(draft) => saveSlaPolicyVersion(draft)
	);

	const canEdit = $derived(has('sla_policy:manage', page.data.user));
	const loadFailed = $derived(loadError !== null);
	const readOnly = $derived(loadFailed || !canEdit);
	const validation = $derived(validateSlaPolicyDraft(section.draft));
	const invalid = $derived(!validation.valid);

	const stageRows = [
		{ key: 'assignment', label: 'Distribuição/atribuição' },
		{ key: 'triage', label: 'Triagem' },
		{ key: 'mapping', label: 'Mapeamento' },
		{ key: 'homologation', label: 'Homologação' },
		{ key: 'development', label: 'Desenvolvimento' }
	] as const;

	function updateMatrix(path: string, value: number): void {
		if (!Number.isFinite(value) || value <= 0) return;
		const draft = structuredClone($state.snapshot(section.draft));
		const [a, b, c] = path.split('.');
		if (a === 'assignment' && (b === 'triage' || b === 'mapping') && c) {
			(draft.matrix.assignment[b] as any)[c] = value;
		} else if ((a === 'triage' || a === 'mapping' || a === 'homologation') && b) {
			(draft.matrix[a] as any)[b] = value;
		}
		section.draft = draft;
	}

	function updateDev(field: 'defaultHours' | 'minHours' | 'maxHours', value: number): void {
		if (!Number.isFinite(value)) return;
		section.draft = {
			...section.draft,
			development: { ...section.draft.development, [field]: value }
		};
	}

	async function handleSave(): Promise<void> {
		if (readOnly || invalid) return;
		if (notifySectionSave(await section.save())) {
			await invalidateAll();
		}
	}
</script>

<SettingsCard
	iconName="schedule"
	title="9. Política de SLA"
	description="Consulte a versão vigente e crie uma nova versão da política de SLA."
>
	{#snippet titleAddon()}
		<InfoTip
			label="Como funciona a política de SLA"
			text="A política define metas por etapa e prioridade. Alterações criam uma nova versão imutável; o frontend não calcula prazos nem dias úteis."
		/>
	{/snippet}

	{#snippet actions()}
		<SectionActions
			dirty={section.dirty}
			saving={section.saving}
			restorable={section.restorable}
			{invalid}
			{loadFailed}
			readOnly={!canEdit}
			onSave={handleSave}
			onCancel={() => section.reset()}
			onRestoreDefaults={() => section.restoreDefaults()}
		/>
	{/snippet}

	{#if loadError}
		<div class="state-box error" role="alert">
			<p><strong>Não foi possível carregar a política de SLA.</strong></p>
			<p>{loadError.message}</p>
			<Button variant="outline-neutral" onclick={() => invalidateAll()}>Tentar novamente</Button>
		</div>
	{:else if !initial}
		<div class="state-box" role="status">
			<p>Nenhuma versão vigente da política de SLA foi encontrada.</p>
		</div>
	{/if}

	{#if initial}
		<section class="summary" aria-label="Versão vigente da política de SLA">
			<div class="summary-grid">
				<div>
					<span class="k">Status</span><span class="v"
						>{initial.status === 'active'
							? 'Vigente'
							: initial.status === 'draft'
								? 'Rascunho'
								: 'Substituída'}</span
					>
				</div>
				<div>
					<span class="k">Vigência</span><span class="v">{initial.effectiveAt ?? '—'}</span>
				</div>
				<div>
					<span class="k">Data de corte</span><span class="v">{initial.cutoffAt ?? '—'}</span>
				</div>
			</div>
			<div class="summary-grid">
				<div><span class="k">Fuso</span><span class="v">{initial.calendar.timezone}</span></div>
				<div>
					<span class="k">Expediente</span><span class="v"
						>{initial.calendar.businessIntervals.map((i) => `${i.start}-${i.end}`).join(' / ') ||
							'—'}</span
					>
				</div>
				<div>
					<span class="k">Feriados cadastrados</span><span class="v"
						>{initial.calendar.holidays.length}</span
					>
				</div>
			</div>
		</section>
	{/if}

	<fieldset class="editor" disabled={readOnly}>
		<legend class="legend">Nova versão</legend>

		<div class="field">
			<label class="label" for="sla-justification"
				>Justificativa <span aria-hidden="true">*</span></label
			>
			<textarea
				id="sla-justification"
				class="textarea"
				rows="3"
				required
				value={section.draft.justification}
				oninput={(e) =>
					(section.draft = {
						...section.draft,
						justification: (e.currentTarget as HTMLTextAreaElement).value
					})}
				placeholder="Descreva o motivo da nova versão"></textarea>
		</div>

		<div class="toggles">
			<p class="label">SLA habilitado por etapa</p>
			<div class="toggle-grid">
				{#each stageRows as row (row.key)}
					<label class="toggle">
						<input
							type="checkbox"
							checked={section.draft.slaEnabled[row.key]}
							onchange={(e) =>
								(section.draft = {
									...section.draft,
									slaEnabled: {
										...section.draft.slaEnabled,
										[row.key]: (e.currentTarget as HTMLInputElement).checked
									}
								})}
						/>
						<span>{row.label}</span>
					</label>
				{/each}
			</div>
		</div>

		<div class="matrix-block">
			<p class="label">Matriz de metas (horas úteis)</p>
			<div class="table-wrap">
				<table class="matrix">
					<thead>
						<tr>
							<th>Etapa / contexto</th>
							{#each SLA_PRIORITIES as priority (priority)}
								<th>{SLA_PRIORITY_LABELS[priority]}</th>
							{/each}
						</tr>
					</thead>
					<tbody>
						{#each SLA_ASSIGNMENT_CONTEXTS as context (context)}
							<tr>
								<td>{SLA_ASSIGNMENT_CONTEXT_LABELS[context]}</td>
								{#each SLA_PRIORITIES as priority (priority)}
									<td>
										<input
											class="num"
											type="number"
											min="0.25"
											step="0.25"
											value={section.draft.matrix.assignment[context][priority]}
											disabled={!section.draft.slaEnabled.assignment}
											oninput={(e) =>
												updateMatrix(
													`assignment.${context}.${priority}`,
													Number((e.currentTarget as HTMLInputElement).value)
												)}
											aria-label={`${SLA_ASSIGNMENT_CONTEXT_LABELS[context]} ${SLA_PRIORITY_LABELS[priority]}`}
										/>
									</td>
								{/each}
							</tr>
						{/each}
						{#each ['triage', 'mapping', 'homologation'] as const as stage (stage)}
							<tr>
								<td
									>{stage === 'triage'
										? 'Triagem'
										: stage === 'mapping'
											? 'Mapeamento'
											: 'Homologação'}</td
								>
								{#each SLA_PRIORITIES as priority (priority)}
									<td>
										<input
											class="num"
											type="number"
											min="0.25"
											step="0.25"
											value={section.draft.matrix[stage][priority]}
											disabled={!section.draft.slaEnabled[stage]}
											oninput={(e) =>
												updateMatrix(
													`${stage}.${priority}`,
													Number((e.currentTarget as HTMLInputElement).value)
												)}
											aria-label={`${stage} ${SLA_PRIORITY_LABELS[priority]}`}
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
					/>
				</label>
			</div>
			<p class="hint">
				Padrão 40h, mínimo 4h e máximo 160h. Regra: mínimo &lt;= padrão &lt;= máximo.
			</p>
		</div>

		{#if invalid && validation.message}
			<p class="field-error" role="alert">{validation.message}</p>
		{/if}
	</fieldset>
</SettingsCard>

<style>
	.state-box {
		padding: var(--spacing-md);
		border: 1px solid var(--white-gray);
		border-radius: var(--radius-sm);
		background: var(--white);
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
	}
	.state-box.error {
		border-color: var(--status-error);
		background: var(--status-error-bg);
	}
	.state-box p {
		margin: 0;
		font-size: 14px;
		color: var(--text-color-primary);
	}
	.summary {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		padding: var(--spacing-md);
		border: 1px solid var(--white-gray);
		border-radius: var(--radius-sm);
		background: var(--white);
	}
	.summary-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--spacing-md);
	}
	.k {
		display: block;
		font-size: 12px;
		color: var(--gray);
	}
	.v {
		display: block;
		font-size: 14px;
		color: var(--text-color-primary);
		word-break: break-word;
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
	.hint,
	.field-error {
		margin: 0;
		font-size: 13px;
	}
	.hint {
		color: var(--gray);
	}
	.field-error {
		color: var(--status-red);
	}
	@media (max-width: 900px) {
		.summary-grid {
			grid-template-columns: 1fr;
		}
		.dev-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
