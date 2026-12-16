<script lang="ts">
	import { onMount, tick } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Textarea from '$lib/components/Textarea.svelte';
	import {
		loadPrioritizationCriteria,
		submitPrioritization
	} from '$lib/services/prioritization.service';
	import { toastState } from '$lib/states/toast.svelte';
	import {
		clearPrioritizationDraft,
		loadPrioritizationDraft,
		loadPrioritizationMockSaved,
		savePrioritizationDraft
	} from '$lib/services/prioritization-draft.service';
	import {
		MAX_JUSTIFICATION_LENGTH,
		MAX_NOTE,
		type CriterionNote,
		type CriterionNotes,
		type PrioritizationCriterion,
		type PrioritizationResult
	} from '$lib/types/prioritization';
	import PrioritizationSuggestionActions from './prioritization/PrioritizationSuggestionActions.svelte';
	import PrioritizationSuggestionSection from './prioritization/PrioritizationSuggestionSection.svelte';
	import { PRIORITIZATION_SIGNAL_LABELS } from './prioritization/prioritization-signal-labels';
	import { createPrioritizationSuggestionFlow } from './prioritization/prioritization-suggestion-flow.svelte';

	interface Props {
		protocol: string;
		// Getter da Complexidade Preliminar da Triagem, lido no clique de sugerir.
		getPreliminaryComplexity?: () => string | undefined;
		// Notas já existentes da última avaliação (reavaliação); vêm do
		// /requests/:protocol/internal via prop do componente pai.
		initialNotes?: CriterionNotes;
		// Justificativa salva da última avaliação; vem do detalhe interno.
		initialJustification?: string;
		// Resultado já persistido no servidor — permite que a UI reflita
		// "alterar prioridade" (botão/sumário) mesmo sem rascunho local.
		existingResult?: PrioritizationResult | null;
		// Renderização sem cartão próprio (ex.: dentro de aba ou modal).
		embedded?: boolean;
		// Modo flutuante: remove chrome do cartão (borda/sombra/margin) e
		// esconde o header interno — o shell flutuante fornece seu próprio header
		// arrastável com minimizar/fechar.
		floating?: boolean;
		onsave?: (result: PrioritizationResult, notes: CriterionNotes, justification: string) => void;
		// Quando fornecido, exibe o botão X e delega o controle de
		// visibilidade ao pai (padrão Modal/CreateUserModal: {#if} + onclose).
		// Em modo flutuante o X não reseta o que foi preenchido.
		onclose?: () => void;
	}

	let {
		protocol,
		getPreliminaryComplexity,
		initialNotes = {},
		initialJustification = '',
		existingResult = null,
		embedded = false,
		floating = false,
		onsave,
		onclose
	}: Props = $props();

	const notesOptions: readonly CriterionNote[] = [1, 2, 3, 4, 5];

	let criteria = $state<PrioritizationCriterion[]>([]);
	let notes = $state<CriterionNotes>({});
	let isLoading = $state(true);
	let loadError = $state('');
	let isSaving = $state(false);
	let missingCriterionIds = $state<string[]>([]);
	let result = $state<PrioritizationResult | null>(null);
	let justification = $state('');
	let isJustificationFromSuggestion = $state(false);
	let isDirtySinceSave = $state(false);
	let saveButtonElement = $state<HTMLButtonElement | null>(null);

	const suggestionFlow = createPrioritizationSuggestionFlow({
		getProtocol: () => protocol,
		getPreliminaryComplexity: () => getPreliminaryComplexity?.(),
		getCriteriaIds: () => criteria.map((criterion) => criterion.id),
		onAccept: (accepted) => {
			notes = { ...accepted.notes };
			justification = accepted.justification;
			isJustificationFromSuggestion = true;
			isDirtySinceSave = true;
			// A sugestão aceita ainda não foi salva; o score só aparece após o PUT.
			result = null;
			missingCriterionIds = [];
			toastState.add('Sugestão aplicada. Revise as notas e salve para confirmar.', 'success');
			// O bloco de ações da sugestão desmonta ao aceitar; o próximo passo é salvar.
			void tick().then(() => saveButtonElement?.focus());
		}
	});
	const suggestion = $derived(suggestionFlow.suggestion);
	const isSuggestionPreview = $derived(suggestion !== null);
	const suggestionByCriterion = $derived(
		new Map((suggestion?.criteria ?? []).map((criterion) => [criterion.id, criterion]))
	);
	const suggestionError = $derived(suggestionFlow.error);
	const suggestionAnnouncement = $derived(suggestionFlow.announcement);
	const isSuggesting = $derived(suggestionFlow.isSuggesting);
	const existingEvaluation = $derived({
		notes,
		justification,
		hasSavedEvaluation: result !== null || existingResult !== null
	});

	const filledCount = $derived(
		criteria.filter((criterion) => notes[criterion.id] !== undefined).length
	);
	const maxScore = $derived(criteria.length * MAX_NOTE);
	const criterionErrors = $derived(new Set(missingCriterionIds));
	const hasSavedNotes = $derived(Object.keys(notes).length > 0);
	const justificationRows = $derived.by(() => {
		const length = isSuggestionPreview
			? (suggestion?.justification.trim().length ?? 0)
			: justification.trim().length;
		return length > 140 ? 7 : 4;
	});

	async function loadCriteria() {
		isLoading = true;
		loadError = '';
		missingCriterionIds = [];
		result = null;
		suggestionFlow.reset();
		isJustificationFromSuggestion = false;

		const loaded = await loadPrioritizationCriteria();

		if (loaded.ok) {
			criteria = loaded.data;
			// Rascunho não-salvo tem prioridade; o estado salvo vem do servidor
			// (`initialNotes`, `initialJustification` e `existingResult`). No
			// modo mock DEV, o snapshot simula a reidratação do backend no reload.
			const draft = loadPrioritizationDraft(protocol);
			const mockSaved = draft ? null : loadPrioritizationMockSaved(protocol);
			if (draft) {
				notes = { ...draft.notes };
				justification = draft.justification;
				result = draft.result ?? null;
				isJustificationFromSuggestion = draft.isJustificationFromSuggestion ?? false;
				isDirtySinceSave = true;
			} else if (mockSaved) {
				notes = { ...mockSaved.notes };
				justification = mockSaved.justification;
				result = mockSaved.result ?? null;
				isJustificationFromSuggestion = false;
				isDirtySinceSave = false;
			} else {
				notes = { ...initialNotes };
				justification = initialJustification;
				result = existingResult ?? null;
				isJustificationFromSuggestion = false;
				isDirtySinceSave = false;
			}
		} else {
			loadError = loaded.error.message;
		}

		isLoading = false;
	}

	onMount(loadCriteria);

	// Rascunho contínuo apenas para alterações ainda não salvas. Depois do PUT
	// bem-sucedido, o estado salvo vem do servidor e o rascunho é limpo.
	$effect(() => {
		const snapshotNotes = $state.snapshot(notes) as CriterionNotes;
		const snapshotJust = justification;
		const snapshotResult = $state.snapshot(result) as PrioritizationResult | null;
		const snapshotFromSuggestion = isJustificationFromSuggestion;
		const isDirty = isDirtySinceSave;
		if (isLoading || isSaving) return;
		if (!isDirty) {
			clearPrioritizationDraft(protocol);
			return;
		}
		const hasContent =
			Object.keys(snapshotNotes).length > 0 ||
			snapshotJust.trim().length > 0 ||
			snapshotResult !== null;
		if (!hasContent) {
			clearPrioritizationDraft(protocol);
			return;
		}
		savePrioritizationDraft(protocol, {
			notes: snapshotNotes,
			justification: snapshotJust,
			result: snapshotResult,
			isJustificationFromSuggestion: snapshotFromSuggestion
		});
	});

	// Mantido para reset explícito futuro se produto exigir; atualmente não usado no close flutuante (R5)
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	function resetCalculatorState(): void {
		notes = {};
		result = null;
		justification = '';
		isJustificationFromSuggestion = false;
		isDirtySinceSave = false;
		missingCriterionIds = [];
		loadError = '';
		isSaving = false;
		isLoading = false;
	}

	function handleClose(): void {
		// Em modo flutuante o X não reseta o que foi preenchido — mantém
		// notas/justificativa/resultado para reabertura sem perda (R5).
		onclose?.();
	}

	function handleNoteChange(criterionId: string) {
		// Um salvamento anterior perde validade quando uma nota é alterada.
		result = null;
		isDirtySinceSave = true;

		// Remove o critério do conjunto de faltantes/erro de validação.
		if (missingCriterionIds.length > 0) {
			missingCriterionIds = missingCriterionIds.filter((id) => id !== criterionId);
		}
	}

	function handleJustificationInput() {
		isDirtySinceSave = true;
	}

	async function handleSuggestPrioritization() {
		await suggestionFlow.suggest();
	}

	function handleDiscardSuggestion() {
		suggestionFlow.discard();
		void tick().then(() => document.getElementById('prioritization-suggest-trigger')?.focus());
	}

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();

		if (isSaving) return;

		missingCriterionIds = [];

		isSaving = true;

		try {
			const submittedJustification = justification.trim();
			const submission = await submitPrioritization(
				protocol,
				criteria,
				notes,
				submittedJustification
			);

			if (submission.ok) {
				result = submission.data;
				// O texto salvo continua visível e volta a ser editável: agora ele
				// faz parte da avaliação persistida, não de uma sugestão pendente.
				justification = submittedJustification;
				isJustificationFromSuggestion = false;
				isDirtySinceSave = false;
				clearPrioritizationDraft(protocol);
				onsave?.(submission.data, notes as CriterionNotes, submittedJustification);
				toastState.add(
					`Prioridade salva: ${submission.data.score}/${submission.data.maxScore} — ${submission.data.level}`,
					'success'
				);
			} else if (submission.error.missingCriterionIds?.length) {
				missingCriterionIds = submission.error.missingCriterionIds;
				toastState.add(submission.error.message, 'error');
			} else {
				toastState.add(submission.error.message, 'error');
			}
		} finally {
			isSaving = false;
		}
	}
</script>

<section
	class="prioritization-calculator"
	class:embedded
	class:floating
	aria-labelledby="prioritization-title"
>
	{#if !floating}
		<div class="header-fixed">
			<h2 id="prioritization-title" class="title">
				<span class="title-text">
					<Icon iconName="calculate" iconSize="sm" />
					Cálculo de Priorização
				</span>
			</h2>
			{#if onclose}
				<button
					type="button"
					class="calculator-close"
					onclick={handleClose}
					aria-label="Fechar calculadora de priorização"
					disabled={isSaving}
				>
					<Icon iconName="close" iconSize="md" />
				</button>
			{/if}
		</div>
	{/if}
	{#if floating}
		<!-- Título oculto para aria-labelledby quando o shell fornece header visível -->
		<h2 id="prioritization-title" class="sr-only">Cálculo de Priorização</h2>
	{/if}

	{#if isLoading}
		<div class="state-message" role="status">Carregando critérios...</div>
	{:else if loadError}
		<div class="state-message error" role="alert">
			<p>{loadError}</p>
			<Button variant="outline" onclick={loadCriteria}>Tentar novamente</Button>
		</div>
	{:else if criteria.length === 0}
		<div class="state-message">Nenhum critério de priorização disponível.</div>
	{:else}
		{#if hasSavedNotes && result === null && filledCount > 0}
			<p class="revaluation-hint">
				Notas existentes carregadas para reavaliação. Ajuste os valores e salve novamente.
			</p>
		{/if}

		<PrioritizationSuggestionSection
			{suggestion}
			error={suggestionError}
			{isSuggesting}
			{isSaving}
			onSuggest={handleSuggestPrioritization}
			onContinueManually={suggestionFlow.continueManually}
		/>

		<p class="sr-only" aria-live="polite" aria-atomic="true">{suggestionAnnouncement}</p>

		<form onsubmit={handleSubmit} novalidate>
			<div class="criteria-list">
				{#each criteria as criterion (criterion.id)}
					{@const suggestedCriterion = suggestionByCriterion.get(criterion.id)}
					<fieldset class="criterion" class:has-error={criterionErrors.has(criterion.id)}>
						<legend class="criterion-legend">
							<span class="criterion-name">{criterion.name}</span>
						</legend>

						<div class="notes-group">
							{#each notesOptions as note (note)}
								{@const isSuggested = suggestedCriterion?.note === note}
								<label
									class="note-option"
									class:selected={notes[criterion.id] === note}
									class:suggested={isSuggested}
									class:suggested-selected={isSuggested && notes[criterion.id] === note}
								>
									<input
										type="radio"
										name="criterion-{criterion.id}"
										value={note}
										bind:group={notes[criterion.id]}
										onchange={() => handleNoteChange(criterion.id)}
										disabled={isSaving}
										aria-describedby={[
											isSuggested ? `criterion-suggestion-${criterion.id}` : '',
											criterionErrors.has(criterion.id) ? `criterion-error-${criterion.id}` : ''
										]
											.filter(Boolean)
											.join(' ') || undefined}
									/>
									<span aria-hidden="true">{note}</span>
									<span class="sr-only">Nota {note} para {criterion.name}</span>
								</label>
							{/each}
						</div>

						{#if suggestedCriterion}
							<div id={`criterion-suggestion-${criterion.id}`} class="criterion-suggestion">
								<p
									class="criterion-suggestion-caption"
									class:is-neutral={suggestedCriterion.isDefault}
								>
									{#if suggestedCriterion.isDefault}
										Sem sinais suficientes · nota neutra 3
									{:else}
										Sinais considerados
									{/if}
								</p>
								<ul
									class="criterion-signals"
									aria-label={`Sinais considerados para ${criterion.name}`}
								>
									{#each suggestedCriterion.sources as source (source.field)}
										<li class="criterion-signal" class:is-default={source.isDefault}>
											<span class="signal-label">
												{PRIORITIZATION_SIGNAL_LABELS[source.field]}
												{#if source.isDefault}
													<span class="signal-default">· sem evidência</span>
												{/if}
											</span>
											<span class="signal-weight">
												<span class="signal-weight-value">peso {source.weight}</span>
												<span class="signal-weight-bar" aria-hidden="true">
													<span
														class="signal-weight-fill"
														style:width={`${(source.weight / 10) * 100}%`}
													></span>
												</span>
											</span>
										</li>
									{/each}
								</ul>
							</div>
						{/if}

						{#if criterionErrors.has(criterion.id)}
							<p id={`criterion-error-${criterion.id}`} class="criterion-error">
								<Icon iconName="warning" iconSize="sm" />
								Selecione uma nota de 1 a 5 para {criterion.name}.
							</p>
						{/if}
					</fieldset>
				{/each}
			</div>

			<div class="justification-field">
				{#if isSuggestionPreview && suggestion}
					<div class="justification-preview">
						<Textarea
							label="Justificativa da sugestão (somente leitura)"
							rows={justificationRows}
							maxlength={MAX_JUSTIFICATION_LENGTH}
							disabled={isSaving}
							readonly={true}
							value={suggestion.justification}
						/>
					</div>
				{:else}
					<Textarea
						label={isJustificationFromSuggestion
							? 'Justificativa da sugestão (somente leitura)'
							: 'Justificativa (opcional)'}
						placeholder="Registrada no histórico da avaliação"
						rows={justificationRows}
						maxlength={MAX_JUSTIFICATION_LENGTH}
						disabled={isSaving}
						readonly={isJustificationFromSuggestion}
						bind:value={justification}
						oninput={handleJustificationInput}
					/>
				{/if}
			</div>

			{#if suggestion}
				<PrioritizationSuggestionActions
					{existingEvaluation}
					{isSaving}
					onAccept={suggestionFlow.accept}
					onDiscard={handleDiscardSuggestion}
				/>
			{/if}

			<div class="footer">
				<div class="score-summary" aria-live="polite">
					<span class="score-total">
						SCORE TOTAL <strong>{result ? result.score : '—'}</strong>
						<span class="score-max">/ {result?.maxScore ?? maxScore}</span>
					</span>
					<span class="score-level">
						Prioridade: <strong>{result ? result.level : '—'}</strong>
					</span>
				</div>

				<Button
					bind:buttonElement={saveButtonElement}
					type="submit"
					loading={isSaving}
					disabled={isSuggestionPreview}
					title={isSuggestionPreview
						? 'Aceite ou descarte a sugestão para salvar as notas'
						: undefined}
				>
					<Icon iconName="check" iconSize="sm" />
					{isSaving ? 'Salvando...' : result ? 'Reavaliar e salvar' : 'Salvar notas'}
				</Button>
			</div>
		</form>
	{/if}
</section>

<style>
	.prioritization-calculator {
		position: relative;
		width: 460px; /* largura fixa — o cartão não muda de tamanho entre estados */
		max-width: 100%;
		background: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-sm);
		box-shadow: var(--regular-shadow);
		padding: var(--spacing-lg);
		margin-top: var(--spacing-lg);
	}

	.prioritization-calculator.floating {
		width: 100%;
		max-width: none;
		margin-top: 0;
		border: none;
		border-radius: 0;
		box-shadow: none;
		padding: 0;
		background: transparent;
	}

	.title {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--spacing-md);
		margin: 0 0 10px;
		color: var(--primary-color);
		font-family: var(--font-montserrat);
		font-size: 18px;
		font-weight: 700;
	}

	.title-text {
		display: inline-flex;
		align-items: center;
		gap: var(--spacing-sm);
	}

	/* Header fixo em relação à calculadora: acompanha a rolagem da aba/modal. */
	.header-fixed {
		position: sticky;
		top: 0;
		z-index: 1;
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--spacing-md);
		background: var(--white);
		border-bottom: 1px solid var(--border-color);
		margin-bottom: 20px;
	}

	/* Botão X no canto superior direito — mesmo padrão visual do Modal. */
	.calculator-close {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		padding: var(--spacing-sm);
		border: none;
		background: none;
		color: var(--gray);
		border-radius: var(--radius-sm);
		cursor: pointer;
		transition: var(--transition-default);
	}

	.calculator-close:hover:not(:disabled) {
		color: var(--primary-color);
	}

	.calculator-close:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.calculator-close:disabled {
		cursor: not-allowed;
		opacity: 0.6;
	}

	.state-message {
		padding: var(--spacing-md);
		border-radius: var(--radius-sm);
		background: var(--status-blue-bg);
		color: var(--black);
		font: var(--paragrafo);
		text-align: center;
	}

	.state-message.error {
		background: var(--status-red-bg);
		color: var(--status-red);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--spacing-md);
	}

	.state-message.error p {
		margin: 0;
	}

	.revaluation-hint {
		margin: 0 0 var(--spacing-md);
		font-size: 13px;
		overflow-wrap: anywhere; /* não deixa o texto alargar o cartão */
		color: var(--gray);
	}

	.criteria-list {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
	}

	.criterion {
		margin: 0;
		padding: var(--spacing-md);
		border: 1px solid var(--white-gray);
		border-radius: var(--radius-sm);
	}

	.criterion.has-error {
		border-color: var(--status-red);
	}

	.criterion-error {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);
		margin: var(--spacing-sm) 0 0;
		color: var(--status-red);
		font-size: 13px;
		font-weight: 600;
		line-height: 1.4;
		overflow-wrap: anywhere;
	}

	.criterion-legend {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 0 var(--spacing-sm);
	}

	.criterion-name {
		font-family: var(--font-montserrat);
		font-size: 15px;
		font-weight: 700;
		color: var(--black);
	}

	.notes-group {
		display: flex;
		gap: var(--spacing-sm);
		flex-wrap: wrap;
		margin-top: var(--spacing-sm);
	}

	.note-option {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 44px;
		height: 44px;
		border: 1px solid var(--white-gray);
		border-radius: var(--radius-sm);
		background: var(--white);
		color: var(--black);
		font-size: 15px;
		font-weight: 600;
		cursor: pointer;
		transition: var(--transition-default);
		user-select: none;
	}

	.note-option:hover:not(:has(input:disabled)) {
		border-color: var(--primary-color);
	}

	.note-option:has(input:focus-visible) {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.note-option.selected {
		background: var(--primary-color);
		border-color: var(--primary-color);
		color: var(--on-primary);
	}

	.note-option.suggested {
		background: var(--suggestion-accent-bg);
		border: 2px solid var(--suggestion-accent);
		color: var(--suggestion-accent-text);
		font-weight: 800;
	}

	/* Sugerida e escolhida ao mesmo tempo: mantém o preenchimento da seleção e
		um anel roxo externo para os dois estados continuarem visíveis. */
	.note-option.suggested.selected {
		background: var(--primary-color);
		border: 2px solid var(--primary-color);
		color: var(--on-primary);
		box-shadow:
			0 0 0 2px var(--white),
			0 0 0 4px var(--suggestion-accent);
	}

	.note-option:has(input:disabled) {
		cursor: not-allowed;
		opacity: 0.6;
	}

	.criterion-suggestion {
		margin-top: var(--spacing-sm);
		padding-top: var(--spacing-sm);
		border-top: 1px dashed var(--suggestion-accent-border);
	}

	.criterion-suggestion-caption {
		margin: 0 0 6px;
		color: var(--suggestion-accent-text);
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.03em;
		line-height: 1.4;
		text-transform: uppercase;
	}

	.criterion-suggestion-caption.is-neutral {
		color: var(--gray);
		font-weight: 600;
		letter-spacing: 0;
		text-transform: none;
	}

	.criterion-signals {
		display: flex;
		flex-direction: column;
		gap: 4px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.criterion-signal {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--spacing-sm);
		min-width: 0;
	}

	.signal-label {
		min-width: 0;
		color: var(--text-color-primary);
		font-size: 12px;
		font-weight: 600;
		line-height: 1.4;
		overflow-wrap: anywhere;
	}

	.signal-default {
		color: var(--gray);
		font-weight: 500;
		font-style: italic;
	}

	.signal-weight {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		flex-shrink: 0;
	}

	.signal-weight-value {
		color: var(--suggestion-accent-text);
		font-size: 11px;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.signal-weight-bar {
		display: block;
		width: 52px;
		height: 5px;
		overflow: hidden;
		border-radius: 999px;
		background: var(--suggestion-accent-bg);
	}

	.signal-weight-fill {
		display: block;
		height: 100%;
		border-radius: 999px;
		background: var(--suggestion-accent);
	}

	.criterion-signal.is-default .signal-weight-value {
		color: var(--gray);
		font-weight: 600;
	}

	.criterion-signal.is-default .signal-weight-bar {
		background: var(--white-gray);
	}

	.criterion-signal.is-default .signal-weight-fill {
		background: var(--gray);
		opacity: 0.55;
	}

	.note-option input {
		position: absolute;
		opacity: 0;
		width: 1px;
		height: 1px;
		pointer-events: none;
	}

	.footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--spacing-md);
		margin-top: var(--spacing-lg);
	}

	.justification-field {
		margin-top: var(--spacing-lg);
	}

	/* Reserva espaço para o contador de caracteres não sobrepor o texto. */
	.justification-field :global(textarea) {
		padding-bottom: 26px;
	}

	/* Prévia da sugestão: o destaque roxo vive só na justificativa e some
		quando o analista aceita a sugestão. */
	.justification-preview :global(label) {
		color: var(--suggestion-accent-text);
	}

	.justification-preview :global(textarea) {
		border-color: var(--suggestion-accent-border);
		border-left: 4px solid var(--suggestion-accent);
		background: var(--suggestion-accent-bg);
		color: var(--text-color-primary);
	}

	.score-summary {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		flex-direction: column;
	}

	.score-total {
		font-size: 14px;
		font-weight: 700;
		color: var(--primary-color);
		letter-spacing: 0.03em;
	}

	.score-total strong {
		font-size: 28px;
		font-weight: 800;
	}

	.score-max {
		font-size: 14px;
		font-weight: 600;
		color: var(--gray);
	}

	.score-level {
		font-size: 15px;
		font-weight: 600;
		color: var(--gray);
	}

	.score-level strong {
		color: var(--secondary-color);
		font-weight: 800;
	}

	@media (max-width: 640px) {
		.title,
		.footer {
			flex-direction: column;
			align-items: flex-start;
		}

		.footer {
			width: 100%;
		}

		.footer :global(button) {
			width: 100%;
		}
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
</style>
