<script lang="ts">
	import { tick } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import type { PrioritizationExistingEvaluation } from '$lib/types/prioritization';

	interface Props {
		existingEvaluation?: PrioritizationExistingEvaluation;
		isSaving?: boolean;
		onAccept: () => void;
		onDiscard: () => void;
	}

	let {
		existingEvaluation = { notes: {}, justification: '', hasSavedEvaluation: false },
		isSaving = false,
		onAccept,
		onDiscard
	}: Props = $props();

	let actionsEl = $state<HTMLElement | null>(null);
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
		// bloco de ações para o leitor de tela continuar no contexto da decisão.
		void tick().then(() => actionsEl?.focus());
	}
</script>

<section
	bind:this={actionsEl}
	class="suggestion-actions"
	aria-label="Decisão da sugestão de prioridade"
	tabindex="-1"
>
	<p class="suggestion-actions-hint">Revise os critérios acima antes de decidir.</p>
	<div class="buttons">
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
	.suggestion-actions {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--spacing-sm);
		margin-top: var(--spacing-md);
		padding: var(--spacing-sm) var(--spacing-md);
		border: 1px solid var(--suggestion-accent-border);
		border-radius: var(--radius-sm);
		background: var(--suggestion-accent-bg);
	}

	.suggestion-actions:focus {
		outline: none;
	}

	.suggestion-actions:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.suggestion-actions-hint {
		margin: 0;
		color: var(--suggestion-accent-text);
		font-size: 12px;
		font-weight: 600;
		line-height: 1.4;
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: var(--spacing-sm);
		margin-left: auto;
	}

	@media (max-width: 640px) {
		.suggestion-actions {
			flex-direction: column;
			align-items: stretch;
		}

		.buttons {
			flex-direction: column;
			margin-left: 0;
		}

		.buttons :global(button) {
			width: 100%;
		}
	}
</style>
