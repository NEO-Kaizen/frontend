<script lang="ts">
	import { onMount, tick } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import type {
		CriterionNotes,
		PrioritizationSignalField,
		PrioritizationSuggestion
	} from '$lib/types/prioritization';

	interface ExistingEvaluation {
		notes: CriterionNotes;
		justification: string;
		hasSavedEvaluation: boolean;
	}

	interface Props {
		suggestion: PrioritizationSuggestion;
		existingEvaluation?: ExistingEvaluation;
		isSaving?: boolean;
		onAccept: () => void;
		onDiscard: () => void;
	}

	let {
		suggestion,
		existingEvaluation = { notes: {}, justification: '', hasSavedEvaluation: false },
		isSaving = false,
		onAccept,
		onDiscard
	}: Props = $props();

	const SOURCE_LABELS: Record<PrioritizationSignalField, string> = {
		operationalImpact: 'Impacto operacional',
		perceivedCriticality: 'Criticidade percebida',
		hasManualControls: 'Controles manuais',
		mainRisks: 'Riscos principais',
		desiredDeadline: 'Prazo desejado',
		executionFrequency: 'Frequência de execução',
		approximateVolume: 'Volume aproximado',
		peopleInvolved: 'Pessoas envolvidas',
		estimatedMonthlyEffort: 'Esforço mensal estimado',
		averageDuration: 'Duração média',
		clientImpact: 'Impacto no cliente',
		dependsOnOtherAreas: 'Depende de outras áreas',
		otherAreasDetail: 'Detalhe das áreas',
		justification: 'Justificativa da solicitação',
		requestType: 'Tipo de solicitação',
		preliminaryComplexity: 'Complexidade preliminar',
		processSteps: 'Etapas do processo',
		systemsUsed: 'Sistemas utilizados'
	};

	const uid = $props.id();
	const titleId = `suggestion-title-${uid}`;

	let panelEl = $state<HTMLElement | null>(null);
	let isConfirmOpen = $state(false);

	const hasExistingNotes = $derived(
		Object.values(existingEvaluation.notes).some((note) => note !== undefined)
	);
	const hasExistingSavedNotes = $derived(hasExistingNotes || existingEvaluation.hasSavedEvaluation);
	const hasExistingJustification = $derived(existingEvaluation.justification.trim().length > 0);
	const hasExistingContent = $derived(hasExistingSavedNotes || hasExistingJustification);
	const confirmDialog = $derived.by(() => {
		if (hasExistingSavedNotes && hasExistingJustification) {
			return {
				title: 'Substituir notas e justificativa existentes?',
				description:
					'Aceitar a sugestão substituirá todas as notas existentes e a justificativa atual. A alteração só será salva ao clicar em Salvar notas.',
				confirmLabel: 'Substituir notas e justificativa'
			};
		}

		if (hasExistingSavedNotes) {
			return {
				title: 'Substituir notas existentes?',
				description:
					'Aceitar a sugestão substituirá todas as notas existentes. A alteração só será salva ao clicar em Salvar notas.',
				confirmLabel: 'Substituir notas'
			};
		}

		return {
			title: 'Substituir justificativa existente?',
			description:
				'Aceitar a sugestão substituirá a justificativa atual. A alteração só será salva ao clicar em Salvar notas.',
			confirmLabel: 'Substituir justificativa'
		};
	});

	onMount(() => {
		panelEl?.focus();
	});

	function handleAcceptClick() {
		if (hasExistingContent) {
			isConfirmOpen = true;
			return;
		}

		applySuggestion();
	}

	function applySuggestion() {
		isConfirmOpen = false;
		onAccept();
		// O diálogo nativo pode devolver o foco ao body ao fechar; devolve ao
		// painel para o leitor de tela continuar no contexto da sugestão.
		tick().then(() => panelEl?.focus());
	}
</script>

{#snippet defaultBadge()}
	<span class="default-badge">Padrão</span>
{/snippet}

<section bind:this={panelEl} class="suggestion-panel" tabindex="-1" aria-labelledby={titleId}>
	<header class="suggestion-header">
		<div class="title-block">
			<h3 id={titleId}>
				<Icon iconName="info" iconSize="sm" />
				Sugestão de prioridade
			</h3>
			<div class="badges" role="group" aria-label="Natureza da sugestão">
				<span class="badge automatic">Automática</span>
				<span class="badge non-binding">Não vinculativa</span>
			</div>
		</div>

		<div
			class="score-block"
			role="group"
			aria-label={`Score sugerido: ${suggestion.score} de ${suggestion.maxScore}. Classificação: ${suggestion.classification}`}
		>
			<span class="score-value">{suggestion.score}</span>
			<span class="score-max">/ {suggestion.maxScore}</span>
			<span class="classification">Classificação: {suggestion.classification}</span>
		</div>
	</header>

	<p class="intro">
		Gerada por regras determinísticas a partir dos sinais da solicitação. Aceitar preenche as notas
		e a justificativa; salvar continua sendo uma decisão sua.
	</p>

	<div class="section">
		<h4>Notas por critério</h4>
		<ul class="criteria-list">
			{#each suggestion.criteria as criterion (criterion.id)}
				<li class="criterion-row">
					<span class="criterion-name">{criterion.name}</span>
					<span class="note-badge">Nota {criterion.note}</span>
					{#if criterion.isDefault}
						{@render defaultBadge()}
					{/if}
				</li>
			{/each}
		</ul>
		<p class="default-legend">
			{@render defaultBadge()}
			Sem sinal de evidência; nota neutra 3.
		</p>
	</div>

	<div class="section">
		<h4>Sinais e pesos</h4>
		<ul class="signals-list">
			{#each suggestion.criteria as criterion (criterion.id)}
				<li class="signal-group">
					<span class="signal-criterion">{criterion.name}</span>
					<ul class="source-list">
						{#each criterion.sources as source (source.field)}
							<li class="source-row">
								<span class="source-label">{SOURCE_LABELS[source.field]}</span>
								<span class="source-detail">peso {source.weight}</span>
								<span class="source-detail">sinal {source.score}</span>
								{#if source.isDefault}
									{@render defaultBadge()}
								{/if}
							</li>
						{/each}
					</ul>
				</li>
			{/each}
		</ul>
		<p class="default-legend">
			{@render defaultBadge()}
			Sinal ausente; sinal neutro 3.
		</p>
	</div>

	<div class="section">
		<h4>Justificativa da sugestão</h4>
		<p class="justification-text">{suggestion.justification}</p>
	</div>

	<p class="rules-version">Regras: {suggestion.rulesVersion}</p>

	<div class="actions">
		<Button type="button" variant="outline-neutral" disabled={isSaving} onclick={onDiscard}>
			Descartar
		</Button>
		<Button type="button" variant="primary" disabled={isSaving} onclick={handleAcceptClick}>
			Aceitar sugestão
		</Button>
	</div>
</section>

<ConfirmDialog
	open={isConfirmOpen}
	title={confirmDialog.title}
	description={confirmDialog.description}
	confirmLabel={confirmDialog.confirmLabel}
	onConfirm={applySuggestion}
	onClose={() => (isConfirmOpen = false)}
/>

<style>
	.suggestion-panel {
		margin: var(--spacing-lg) 0;
		padding: var(--spacing-md);
		border: 1px solid var(--status-blue);
		border-left-width: 4px;
		border-radius: var(--radius-sm);
		background: var(--status-blue-bg);
	}

	.suggestion-panel:focus {
		outline: none;
	}

	.suggestion-panel:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.suggestion-header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--spacing-md);
	}

	.title-block {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		min-width: 0;
	}

	h3 {
		display: inline-flex;
		align-items: center;
		gap: var(--spacing-sm);
		margin: 0;
		color: var(--primary-color);
		font-family: var(--font-montserrat);
		font-size: 16px;
		font-weight: 700;
	}

	.badges {
		display: flex;
		flex-wrap: wrap;
		gap: var(--spacing-xs);
	}

	.badge {
		display: inline-flex;
		align-items: center;
		padding: 2px 8px;
		border-radius: 999px;
		font-size: 12px;
		font-weight: 700;
		line-height: 1.4;
	}

	.badge.automatic {
		background: var(--status-green-bg);
		border: 1px solid var(--status-green);
		color: var(--status-green);
	}

	.badge.non-binding {
		background: var(--status-yellow-bg);
		border: 1px solid var(--status-yellow);
		color: var(--status-yellow);
	}

	.score-block {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 4px;
		padding: var(--spacing-sm) var(--spacing-md);
		border: 1px solid var(--white-gray);
		border-radius: var(--radius-sm);
		background: var(--white);
	}

	.score-value {
		color: var(--primary-color);
		font-size: 28px;
		font-weight: 800;
		line-height: 1;
	}

	.score-max {
		color: var(--gray);
		font-size: 14px;
		font-weight: 600;
	}

	.classification {
		flex-basis: 100%;
		color: var(--secondary-color);
		font-size: 13px;
		font-weight: 700;
	}

	.intro {
		margin: var(--spacing-sm) 0 var(--spacing-md);
		color: var(--text-color-primary);
		font-size: 13px;
		line-height: 1.5;
		overflow-wrap: anywhere;
	}

	.section {
		margin-top: var(--spacing-md);
	}

	h4 {
		margin: 0 0 var(--spacing-sm);
		color: var(--black);
		font-family: var(--font-montserrat);
		font-size: 13px;
		font-weight: 700;
		letter-spacing: 0.02em;
		text-transform: uppercase;
	}

	.criteria-list,
	.signals-list,
	.source-list {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.criteria-list {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.criterion-row {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--spacing-sm);
		padding: 6px var(--spacing-sm);
		border-radius: var(--radius-sm);
		background: var(--white);
	}

	.criterion-name,
	.signal-criterion {
		flex: 1;
		min-width: 140px;
		font-size: 13px;
		font-weight: 600;
		color: var(--black);
		overflow-wrap: anywhere;
	}

	.note-badge {
		padding: 2px 8px;
		border: 1px solid var(--secondary-color);
		border-radius: 999px;
		color: var(--secondary-color);
		font-size: 12px;
		font-weight: 700;
		white-space: nowrap;
	}

	.default-badge {
		padding: 2px 6px;
		border: 1px solid var(--status-neutral);
		border-radius: 999px;
		background: var(--status-neutral-bg);
		color: var(--status-neutral);
		font-size: 11px;
		font-weight: 700;
		white-space: nowrap;
	}

	.default-legend {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--spacing-xs);
		margin: var(--spacing-sm) 0 0;
		color: var(--gray);
		font-size: 12px;
		line-height: 1.4;
	}

	.signals-list {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
	}

	.signal-group {
		padding: var(--spacing-sm);
		border-radius: var(--radius-sm);
		background: var(--white);
	}

	.signal-criterion {
		display: block;
		margin-bottom: 4px;
		font-size: 12px;
	}

	.source-list {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.source-row {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--spacing-sm);
		font-size: 12px;
	}

	.source-label {
		flex: 1;
		min-width: 140px;
		color: var(--text-color-primary);
		overflow-wrap: anywhere;
	}

	.source-detail {
		color: var(--gray);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.justification-text {
		margin: 0;
		padding: var(--spacing-sm);
		border: 1px solid var(--white-gray);
		border-radius: var(--radius-sm);
		background: var(--white);
		color: var(--text-color-primary);
		font-size: 12px;
		line-height: 1.6;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.rules-version {
		margin: var(--spacing-sm) 0 0;
		color: var(--gray);
		font-size: 12px;
	}

	.actions {
		display: flex;
		justify-content: flex-end;
		flex-wrap: wrap;
		gap: var(--spacing-sm);
		margin-top: var(--spacing-md);
	}

	@media (max-width: 640px) {
		.suggestion-header {
			flex-direction: column;
		}

		.score-block {
			width: 100%;
			box-sizing: border-box;
		}

		.actions {
			flex-direction: column;
		}

		.actions :global(button) {
			width: 100%;
		}
	}
</style>
