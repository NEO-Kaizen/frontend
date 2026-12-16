import { loadPrioritizationSuggestion } from '$lib/services/prioritization.service';
import type { PrioritizationSuggestion } from '$lib/types/prioritization';

interface PrioritizationSuggestionFlowOptions {
	getProtocol: () => string;
	getPreliminaryComplexity?: () => string | undefined;
	getCriteriaIds?: () => readonly string[];
	onAccept: (suggestion: PrioritizationSuggestion) => void;
}

export interface PrioritizationSuggestionFlow {
	readonly suggestion: PrioritizationSuggestion | null;
	readonly error: string;
	readonly announcement: string;
	readonly isSuggesting: boolean;
	suggest(): Promise<void>;
	accept(): void;
	discard(): void;
	continueManually(): void;
	reset(): void;
}

// Estado e orquestração da Sugestão de prioridade (RF30). Fica fora da
// Calculadora para a tela cuidar apenas do formulário e da apresentação.
export function createPrioritizationSuggestionFlow({
	getProtocol,
	getPreliminaryComplexity,
	getCriteriaIds,
	onAccept
}: PrioritizationSuggestionFlowOptions): PrioritizationSuggestionFlow {
	let suggestion = $state<PrioritizationSuggestion | null>(null);
	let error = $state('');
	let announcement = $state('');
	let isSuggesting = $state(false);
	let requestId = 0;

	async function suggest(): Promise<void> {
		if (isSuggesting) return;

		const currentRequestId = ++requestId;
		isSuggesting = true;
		suggestion = null;
		error = '';
		announcement = 'Calculando sugestão de prioridade.';

		const outcome = await loadPrioritizationSuggestion(
			getProtocol(),
			getPreliminaryComplexity?.(),
			getCriteriaIds?.()
		);

		// Reset, descarte ou uma nova sugestão tornam esta resposta obsoleta.
		if (currentRequestId !== requestId) return;

		isSuggesting = false;

		if (outcome.ok) {
			suggestion = outcome.data;
			announcement = `Sugestão de prioridade pronta: ${outcome.data.score} de ${outcome.data.maxScore}, classificação ${outcome.data.classification}.`;
			return;
		}

		error = outcome.error.message;
		announcement =
			'Não foi possível calcular a sugestão de prioridade. Continue preenchendo as notas manualmente.';
	}

	function accept(): void {
		if (!suggestion) return;

		onAccept(suggestion);
		// Depois de aceita, a sugestão deixa de ser uma prévia: some o destaque
		// e as ações de decidir. A justificativa aplicada segue somente leitura
		// até o PUT, controlada pela própria calculadora.
		clear('Sugestão aplicada às notas. Revise e clique em Salvar notas para confirmar.');
	}

	function clear(nextAnnouncement: string): void {
		requestId += 1;
		suggestion = null;
		error = '';
		isSuggesting = false;
		announcement = nextAnnouncement;
	}

	function discard(): void {
		clear('Sugestão descartada.');
	}

	function continueManually(): void {
		error = '';
		announcement = 'Preenchimento manual disponível.';
	}

	function reset(): void {
		clear('');
	}

	return {
		get suggestion() {
			return suggestion;
		},
		get error() {
			return error;
		},
		get announcement() {
			return announcement;
		},
		get isSuggesting() {
			return isSuggesting;
		},
		suggest,
		accept,
		discard,
		continueManually,
		reset
	};
}
