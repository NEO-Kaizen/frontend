import { checkDemandDuplicates, type DuplicateCheckOutcome } from '$lib/services/duplicate.service';
import type { DuplicateAlertItem } from '$lib/types/duplicate';
import type { DemandBlock } from '$lib/types/request';

export type DemandAdvanceDecision = 'advance' | 'show-medium' | 'blocked';

interface DuplicateAlertFlowOptions {
	getDemand: () => DemandBlock;
	isOnDemandStep: () => boolean;
}

interface PendingDestination {
	stepId: number;
	demandKey: string;
}

export interface DuplicateAlertFlow {
	readonly isChecking: boolean;
	readonly isDialogOpen: boolean;
	readonly highItems: DuplicateAlertItem[];
	readonly mediumItems: DuplicateAlertItem[];
	readonly hasMediumAlert: boolean;
	readonly activePendingStepId: number | null;
	readonly announcement: string;
	resolveAdvanceDecision(): Promise<DemandAdvanceDecision>;
	setPendingDestination(stepId: number): void;
	clearPendingDestination(): void;
	review(): void;
	acceptDuplicates(): number | null;
	reset(): void;
}

// Estado e regras do Alerta de duplicidade (RF16) na aba de Demanda. Fica fora
// do formulário para a tela cuidar só da navegação entre etapas.
export function createDuplicateAlertFlow({
	getDemand,
	isOnDemandStep
}: DuplicateAlertFlowOptions): DuplicateAlertFlow {
	let duplicateAlert = $state<DuplicateCheckOutcome | null>(null);
	let duplicateCheckKey = $state('');
	let latestCheckId = 0;
	let isChecking = $state(false);
	let isDialogOpen = $state(false);
	let pendingDestination = $state<PendingDestination | null>(null);

	const currentDemandKey = $derived(JSON.stringify(getDemand()));
	// Alerta só vale para a Demanda consultada: editar qualquer campo o remove
	// da tela até a próxima checagem.
	const activeAlert = $derived(
		duplicateAlert && currentDemandKey === duplicateCheckKey ? duplicateAlert : null
	);
	const highItems = $derived(activeAlert?.action === 'block' ? activeAlert.items : []);
	const mediumItems = $derived(activeAlert?.action === 'warn' ? activeAlert.items : []);
	const hasMediumAlert = $derived(isOnDemandStep() && mediumItems.length > 0);
	const activePendingStepId = $derived(
		pendingDestination && pendingDestination.demandKey === currentDemandKey
			? pendingDestination.stepId
			: null
	);
	const announcement = $derived.by(() => {
		if (isChecking) return 'Verificando solicitações com características em comum.';
		if (activeAlert?.action === 'warn') {
			return 'Encontramos solicitações com características em comum.';
		}
		return '';
	});

	function rememberOutcome(outcome: DuplicateCheckOutcome): void {
		duplicateAlert = outcome;
		duplicateCheckKey = currentDemandKey;
	}

	async function requestCheck(demandBlock: DemandBlock): Promise<DuplicateCheckOutcome | null> {
		const checkId = ++latestCheckId;
		const demandKey = currentDemandKey;

		isChecking = true;
		duplicateAlert = null;
		duplicateCheckKey = demandKey;

		const outcome = await checkDemandDuplicates(demandBlock);

		// Cancelar/resetar ou uma nova checagem tornam esta resposta obsoleta.
		if (checkId !== latestCheckId) return null;

		isChecking = false;

		// A Demanda mudou ou a etapa não é mais a atual: descarta a resposta.
		if (!isOnDemandStep() || currentDemandKey !== demandKey) return null;

		return outcome;
	}

	// `block` abre o modal e para. `show-medium` mantém o usuário na aba 2 para
	// ler o bloco inline; o próximo Avançar libera o avanço sem novo POST.
	async function resolveAdvanceDecision(): Promise<DemandAdvanceDecision> {
		const currentAlert = activeAlert;

		// Média já visível: o segundo clique é a confirmação e libera o avanço.
		if (currentAlert?.action === 'warn') return 'advance';

		const outcome = currentAlert ?? (await requestCheck(getDemand()));

		if (!outcome) return 'blocked';

		if (outcome.action === 'block') {
			rememberOutcome(outcome);
			isDialogOpen = true;
			return 'blocked';
		}

		if (outcome.action === 'warn') {
			rememberOutcome(outcome);
			return 'show-medium';
		}

		// `none` fica memoizado para não repetir a consulta ao revisitar a etapa.
		// Erros não ficam: uma nova tentativa pode recuperar a checagem.
		if (outcome.action === 'allow' && outcome.shouldMemoize) {
			rememberOutcome(outcome);
		}

		return 'advance';
	}

	function setPendingDestination(stepId: number): void {
		pendingDestination = { stepId, demandKey: currentDemandKey };
	}

	function clearPendingDestination(): void {
		pendingDestination = null;
	}

	function review(): void {
		isDialogOpen = false;
	}

	function acceptDuplicates(): number | null {
		const destination = activePendingStepId;
		reset();
		return destination;
	}

	function reset(): void {
		latestCheckId += 1;
		duplicateAlert = null;
		duplicateCheckKey = '';
		isChecking = false;
		isDialogOpen = false;
		pendingDestination = null;
	}

	return {
		get isChecking() {
			return isChecking;
		},
		get isDialogOpen() {
			return isDialogOpen;
		},
		get highItems() {
			return highItems;
		},
		get mediumItems() {
			return mediumItems;
		},
		get hasMediumAlert() {
			return hasMediumAlert;
		},
		get activePendingStepId() {
			return activePendingStepId;
		},
		get announcement() {
			return announcement;
		},
		resolveAdvanceDecision,
		setPendingDestination,
		clearPendingDestination,
		review,
		acceptDuplicates,
		reset
	};
}
