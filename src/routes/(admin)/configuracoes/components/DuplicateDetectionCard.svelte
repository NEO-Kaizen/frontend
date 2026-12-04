<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import InfoTip from '$lib/components/InfoTip.svelte';
	import { DEFAULT_DUPLICATE_DETECTION } from '$lib/config/portal-defaults';
	import { saveDuplicateDetection } from '$lib/config/portal-config.service';
	import { has } from '$lib/services/access.service';
	import { SectionState } from '$lib/states/section.svelte';
	import type { DuplicateDetectionSettings, PortalConfigLoadError } from '$lib/types/portal-config';
	import {
		isValidDuplicateWindowMonths,
		MAX_DUPLICATE_WINDOW_MONTHS,
		MIN_DUPLICATE_WINDOW_MONTHS
	} from '$lib/utils/validations';
	import { notifySectionSave } from '$lib/utils/feedback';
	import SectionActions from './SectionActions.svelte';
	import SettingsCard from './SettingsCard.svelte';

	interface Props {
		initial: DuplicateDetectionSettings | null;
		loadError: PortalConfigLoadError | null;
	}

	let { initial, loadError }: Props = $props();

	// O `SectionState` captura o estado inicial uma única vez; a revalidação
	// da página atualiza o `pristine` pelos retornos de save/reset.
	const section = new SectionState<DuplicateDetectionSettings>(
		untrack(() => initial ?? DEFAULT_DUPLICATE_DETECTION),
		DEFAULT_DUPLICATE_DETECTION,
		(draft) => saveDuplicateDetection(draft)
	);

	// Leitura autoritativa falhou: o draft pode ser o fallback local — bloqueia
	// edição e salvamento até a revalidação.
	const loadFailed = $derived(loadError !== null);
	const canEdit = $derived(has('portal_setting:manage', page.data.user));
	const readOnly = $derived(loadFailed || !canEdit);

	const invalid = $derived(!isValidDuplicateWindowMonths(section.draft.completedWindowMonths));

	// Desligar a flag esvazia o índice e zera os alertas; a confirmação só
	// aparece quando o rascunho transita de ligado para desligado.
	let confirmDisable = $state(false);

	async function persistSave(): Promise<void> {
		if (readOnly || invalid) return;
		if (notifySectionSave(await section.save())) {
			await invalidateAll();
		}
	}

	async function handleSave(): Promise<void> {
		if (readOnly || invalid) return;

		if (section.pristine.enabled && !section.draft.enabled) {
			confirmDisable = true;
			return;
		}

		await persistSave();
	}
</script>

<SettingsCard
	iconName="content_copy"
	title="8. Detecção de duplicidade"
	description="Configure o Alerta de duplicidade e a janela das Solicitações concluídas no corpus."
>
	{#snippet titleAddon()}
		<InfoTip
			label="Como funciona a detecção de duplicidade"
			text="A detecção compara os textos das Solicitações para avisar quando há características em comum. Desligar a flag esvazia o índice e faz os alertas responderem vazios."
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
		<div class="load-error" role="alert">
			<p>
				<strong>Não foi possível carregar a configuração de duplicidade.</strong>
				A edição e o salvamento estão bloqueados para evitar sobrescrever os dados salvos.
			</p>
			<Button variant="outline-neutral" onclick={() => invalidateAll()}>Tentar novamente</Button>
		</div>
	{/if}

	<fieldset class="duplicates-body" disabled={readOnly}>
		<label class="toggle-row">
			<input class="switch-input" type="checkbox" bind:checked={section.draft.enabled} />
			<span class="switch" aria-hidden="true"></span>
			<span class="toggle-text">
				<span class="toggle-title">Ativar detecção de duplicidade</span>
				<span class="toggle-description">
					Exibe o Alerta de duplicidade ao solicitante quando há Solicitações com características em
					comum.
				</span>
			</span>
		</label>

		<div class="window-field">
			<label class="window-label" for="duplicate-window-months">
				Janela de conclusão (meses)
			</label>
			<input
				id="duplicate-window-months"
				class="window-input"
				class:invalid
				type="number"
				min={MIN_DUPLICATE_WINDOW_MONTHS}
				max={MAX_DUPLICATE_WINDOW_MONTHS}
				step="1"
				inputmode="numeric"
				aria-invalid={invalid}
				aria-describedby="duplicate-window-hint"
				bind:value={section.draft.completedWindowMonths}
			/>
			<span class="window-hint" id="duplicate-window-hint">
				Por quantos meses uma Solicitação concluída continua no corpus. Use um número inteiro entre {MIN_DUPLICATE_WINDOW_MONTHS}
				e {MAX_DUPLICATE_WINDOW_MONTHS}.
			</span>
		</div>

		{#if invalid}
			<p class="field-error" role="alert">
				Informe um número inteiro entre {MIN_DUPLICATE_WINDOW_MONTHS} e {MAX_DUPLICATE_WINDOW_MONTHS}
				meses.
			</p>
		{/if}

		{#if !section.draft.enabled}
			<p class="off-note" role="note">
				Com a detecção desligada, o índice é esvaziado e os alertas deixam de aparecer.
			</p>
		{/if}
	</fieldset>
</SettingsCard>

<ConfirmDialog
	open={confirmDisable}
	title="Desligar a detecção de duplicidade?"
	description="O índice será esvaziado e os alertas deixarão de aparecer. As Solicitações não são alteradas e a configuração pode ser ligada novamente depois."
	confirmLabel="Desligar"
	cancelLabel="Voltar"
	onConfirm={() => {
		confirmDisable = false;
		void persistSave();
	}}
	onClose={() => (confirmDisable = false)}
/>

<style>
	.duplicates-body {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-lg);
		border: none;
		padding: 0;
		margin: 0;
	}

	.toggle-row {
		position: relative;
		display: flex;
		align-items: flex-start;
		gap: var(--spacing-md);
		padding: var(--spacing-md);
		border: 1px solid var(--white-gray);
		border-radius: var(--radius-sm);
		background-color: var(--white);
		cursor: pointer;
		transition: var(--transition-default);
	}

	.toggle-row:hover {
		border-color: var(--secondary-color);
	}

	.toggle-row:has(.switch-input:checked) {
		border-color: var(--secondary-color);
		background-color: var(--tint);
	}

	.switch-input {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		opacity: 0;
	}

	.switch {
		position: relative;
		width: 42px;
		height: 24px;
		border-radius: 999px;
		background-color: var(--gray);
		flex-shrink: 0;
		margin-top: 2px;
		transition: var(--transition-default);
	}

	.switch::after {
		content: '';
		position: absolute;
		top: 3px;
		left: 3px;
		width: 18px;
		height: 18px;
		border-radius: 50%;
		background-color: var(--white);
		box-shadow: 0 1px 3px rgba(15, 26, 42, 0.25);
		transition: transform var(--transition-default);
	}

	.switch-input:checked + .switch {
		background-color: var(--secondary-color);
	}

	.switch-input:checked + .switch::after {
		transform: translateX(18px);
	}

	.switch-input:focus-visible + .switch {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	fieldset:disabled .toggle-row {
		cursor: not-allowed;
		opacity: 0.7;
	}

	.toggle-text {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		min-width: 0;
	}

	.toggle-title {
		font: var(--label);
		color: var(--text-color-primary);
	}

	.toggle-description {
		margin: 0;
		font: var(--paragrafo);
		font-size: 14px;
		color: var(--gray);
	}

	.window-field {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--spacing-xs);
		max-width: 420px;
	}

	.window-label {
		font: var(--label);
		color: var(--text-color-primary);
	}

	.window-input {
		width: 120px;
		box-sizing: border-box;
		padding: var(--spacing-sm) var(--spacing-md);
		border: var(--border-default);
		border-radius: var(--radius-sm);
		font: var(--paragrafo);
		color: var(--text-color-primary);
		background-color: var(--white);
	}

	.window-input:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.window-input.invalid {
		border-color: var(--status-error);
	}

	.window-hint {
		font-size: 13px;
		color: var(--gray);
	}

	.field-error {
		margin: 0;
		font-size: 13px;
		color: var(--status-red);
	}

	.off-note {
		margin: 0;
		padding: var(--spacing-sm) var(--spacing-md);
		border: 1px solid var(--status-warning);
		border-radius: var(--radius-sm);
		background-color: var(--status-warning-bg);
		color: var(--text-color-primary);
		font-size: 13px;
	}

	.load-error {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--spacing-md);
		flex-wrap: wrap;
		padding: var(--spacing-md) var(--spacing-lg);
		border: 1px solid var(--status-error);
		border-radius: var(--radius-sm);
		background-color: var(--status-error-bg);
		color: var(--rich-black);
	}

	.load-error p {
		margin: 0;
		font-size: 14px;
	}
</style>
