<script lang="ts">
	import { onMount, tick } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import type {
		PrioritizationExistingEvaluation,
		PrioritizationSuggestion
	} from '$lib/types/prioritization';
	import PrioritizationSuggestionCriteriaList from './PrioritizationSuggestionCriteriaList.svelte';
	import PrioritizationSuggestionSourcesList from './PrioritizationSuggestionSourcesList.svelte';

	interface Props {
		suggestion: PrioritizationSuggestion;
		existingEvaluation?: PrioritizationExistingEvaluation;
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
		void tick().then(() => panelEl?.focus());
	}
</script>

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
		<PrioritizationSuggestionCriteriaList criteria={suggestion.criteria} />
	</div>

	<div class="section">
		<h4>Sinais e pesos</h4>
		<PrioritizationSuggestionSourcesList criteria={suggestion.criteria} />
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
		--suggestion-pill-radius: 999px;
		--suggestion-badge-padding: 2px 6px;
		--suggestion-note-padding: 2px 8px;
		--suggestion-body-size: 13px;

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
		padding: var(--suggestion-badge-padding);
		border-radius: var(--suggestion-pill-radius);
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
		font-size: var(--suggestion-body-size);
		font-weight: 700;
	}

	.intro {
		margin: var(--spacing-sm) 0 var(--spacing-md);
		color: var(--text-color-primary);
		font-size: var(--suggestion-body-size);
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
		font-size: var(--suggestion-body-size);
		font-weight: 700;
		letter-spacing: 0.02em;
		text-transform: uppercase;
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
