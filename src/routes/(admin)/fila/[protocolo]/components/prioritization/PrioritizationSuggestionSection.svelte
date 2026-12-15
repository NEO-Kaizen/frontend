<script lang="ts">
	import { tick } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import type {
		PrioritizationExistingEvaluation,
		PrioritizationSuggestion
	} from '$lib/types/prioritization';
	import PrioritizationSuggestionPanel from './PrioritizationSuggestionPanel.svelte';

	interface Props {
		suggestion: PrioritizationSuggestion | null;
		error: string;
		isSuggesting: boolean;
		isSaving: boolean;
		existingEvaluation: PrioritizationExistingEvaluation;
		onSuggest: () => Promise<void>;
		onAccept: () => void;
		onDiscard: () => void;
		onContinueManually: () => void;
	}

	let {
		suggestion,
		error,
		isSuggesting,
		isSaving,
		existingEvaluation,
		onSuggest,
		onAccept,
		onDiscard,
		onContinueManually
	}: Props = $props();

	let triggerElement = $state<HTMLButtonElement | null>(null);
	let toolbarElement = $state<HTMLElement | null>(null);
	let retryElement = $state<HTMLButtonElement | null>(null);

	function focusSuggestionTrigger() {
		void tick().then(() => triggerElement?.focus());
	}

	function focusSuggestionToolbar() {
		void tick().then(() => toolbarElement?.focus());
	}

	// O botão de retry nasce depois do erro; devolve o foco para ele em vez de
	// tentar focar o gatilho enquanto ele está desabilitado pelo loading.
	$effect(() => {
		// Durante o salvamento o retry fica desabilitado; quando ele termina, o
		// effect roda de novo e devolve o foco ao botão habilitado.
		if (!error || isSaving) return;
		void tick().then(() => retryElement?.focus());
	});

	async function handleSuggestPrioritization() {
		if (isSaving || isSuggesting) return;
		const request = onSuggest();
		// Durante o loading o gatilho fica disabled; o toolbar focável mantém
		// o contexto até a sugestão (painel) ou o erro (retry) assumir o foco.
		focusSuggestionToolbar();
		await request;
	}

	function handleAcceptSuggestion() {
		if (isSaving) return;
		onAccept();
	}

	function handleDiscardSuggestion() {
		onDiscard();
		focusSuggestionTrigger();
	}

	function handleContinueManually() {
		onContinueManually();
		focusSuggestionTrigger();
	}
</script>

<div
	bind:this={toolbarElement}
	class="suggestion-toolbar"
	role="group"
	aria-label="Ações da sugestão de prioridade"
	tabindex="-1"
>
	<p class="suggestion-hint">
		Use uma sugestão automática como ponto de partida ou preencha as notas manualmente.
	</p>
	<Button
		bind:buttonElement={triggerElement}
		type="button"
		variant="outline"
		loading={isSuggesting}
		disabled={isSaving}
		onclick={handleSuggestPrioritization}
	>
		<Icon iconName="suggestion" iconSize="sm" />
		{isSuggesting ? 'Calculando sugestão...' : 'Sugerir prioridade'}
	</Button>
</div>

{#if error}
	<div class="suggestion-error" role="alert">
		<p>{error}</p>
		<p class="suggestion-error-hint">Você pode continuar preenchendo as notas manualmente.</p>
		<div class="suggestion-error-actions">
			<Button
				bind:buttonElement={retryElement}
				variant="outline"
				disabled={isSaving}
				onclick={handleSuggestPrioritization}
			>
				Tentar novamente
			</Button>
			<Button variant="outline-neutral" disabled={isSaving} onclick={handleContinueManually}>
				Continuar manualmente
			</Button>
		</div>
	</div>
{/if}

{#if suggestion}
	<PrioritizationSuggestionPanel
		{suggestion}
		{existingEvaluation}
		{isSaving}
		onAccept={handleAcceptSuggestion}
		onDiscard={handleDiscardSuggestion}
	/>
{/if}

<style>
	.suggestion-toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--spacing-md);
		margin-bottom: var(--spacing-md);
		padding: var(--spacing-sm) var(--spacing-md);
		border: 1px dashed var(--white-gray);
		border-radius: var(--radius-sm);
		background: var(--background-color);
	}

	.suggestion-toolbar:focus {
		outline: none;
	}

	.suggestion-toolbar:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.suggestion-hint {
		flex: 1;
		min-width: 180px;
		margin: 0;
		color: var(--gray);
		font-size: 13px;
		line-height: 1.5;
		overflow-wrap: anywhere;
	}

	.suggestion-error {
		margin-bottom: var(--spacing-md);
		padding: var(--spacing-md);
		border: 1px solid var(--status-red);
		border-radius: var(--radius-sm);
		background: var(--status-red-bg);
		color: var(--status-red);
		font-size: 13px;
		line-height: 1.5;
	}

	.suggestion-error p {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.suggestion-error p.suggestion-error-hint {
		margin-top: var(--spacing-xs);
		font-weight: 600;
	}

	.suggestion-error-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--spacing-sm);
		margin-top: var(--spacing-sm);
	}

	@media (max-width: 640px) {
		.suggestion-toolbar {
			flex-direction: column;
			align-items: stretch;
		}

		.suggestion-toolbar :global(button) {
			width: 100%;
		}

		.suggestion-error-actions {
			flex-direction: column;
		}
	}
</style>
