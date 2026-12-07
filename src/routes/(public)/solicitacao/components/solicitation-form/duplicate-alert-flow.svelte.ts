import { checkDemandDuplicates, type DuplicateCheckOutcome } from '$lib/services/duplicate.service';
import type { DuplicateAlertItem } from '$lib/types/duplicate';
import type { DemandBlock } from '$lib/types/request';

export type DemandAdvanceDecision = 'advance' | 'blocked';

// A visão de duplicidades pode chegar incompleta enquanto o índice do backend
// atualiza; depois deste intervalo o alerta memoizado é reconsultado.
export const DUPLICATE_ALERT_RECHECK_MS = 15_000;

interface DuplicateAlertFlowOptions {
	getDemand: () => DemandBlock;
	isOnDemandStep: () => boolean;
	now?: () => number;
}

interface PendingDestination {
	stepId: number;
	demandKey: string;
}

export interface DuplicateAlertFlow {
	readonly isChecking: boolean;
	readonly isDialogOpen: boolean;
	readonly highItems: DuplicateAlertItem[];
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
	isOnDemandStep,
	now = () => Date.now()
}: DuplicateAlertFlowOptions): DuplicateAlertFlow {
	let duplicateAlert = $state<DuplicateCheckOutcome | null>(null);
	let duplicateCheckKey = $state('');
	let lastCheckedAt = 0;
	let latestCheckId = 0;
	let isChecking = $state(false);
	let isDialogOpen = $state(false);
	let recheckOnNextAdvance = false;
	let pendingDestination = $state<PendingDestination | null>(null);

	const currentDemandKey = $derived(JSON.stringify(getDemand()));
	// Alerta só vale para a Demanda consultada: editar qualquer campo o remove
	// da tela até a próxima checagem.
	const activeAlert = $derived(
		duplicateAlert && currentDemandKey === duplicateCheckKey ? duplicateAlert : null
	);
	const highItems = $derived(activeAlert?.action === 'block' ? activeAlert.items : []);
	const activePendingStepId = $derived(
		pendingDestination && pendingDestination.demandKey === currentDemandKey
			? pendingDestination.stepId
			: null
	);
	const announcement = $derived(isChecking ? 'Verificando possíveis duplicidades…' : '');

	function rememberOutcome(outcome: DuplicateCheckOutcome): void {
		duplicateAlert = outcome;
		duplicateCheckKey = currentDemandKey;
		lastCheckedAt = now();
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

	// `block` abre o modal e para. `allow` avança; `none` fica memoizado para
	// não repetir a consulta, enquanto erro/resposta inválida pode tentar de novo.
	async function resolveAdvanceDecision(): Promise<DemandAdvanceDecision> {
		const existingAlert = activeAlert;
		const shouldRecheck = recheckOnNextAdvance;
		recheckOnNextAdvance = false;

		const isFreshAlert =
			existingAlert !== null &&
			!shouldRecheck &&
			now() - lastCheckedAt < DUPLICATE_ALERT_RECHECK_MS;
		const outcome = isFreshAlert ? existingAlert : await requestCheck(getDemand());

		if (!outcome) return 'blocked';

		if (outcome.action === 'block') {
			// Reusar um alerta fresco não pode renovar o TTL: só a resposta nova
			// do servidor atualiza o instante da checagem.
			if (!isFreshAlert) rememberOutcome(outcome);
			isDialogOpen = true;
			return 'blocked';
		}

		// Falha ao revalidar não pode liberar um alerta que já estava bloqueando:
		// mantém a lista anterior e o usuário decide se cria mesmo assim.
		if (existingAlert?.action === 'block' && !outcome.shouldMemoize) {
			rememberOutcome(existingAlert);
			isDialogOpen = true;
			return 'blocked';
		}

		if (outcome.shouldMemoize && !isFreshAlert) {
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
		// Ao revisar, o índice pode ter mudado; o próximo avanço reconsulta para
		// não reapresentar a mesma lista incompleta.
		if (activeAlert?.action === 'block') recheckOnNextAdvance = true;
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
		lastCheckedAt = 0;
		recheckOnNextAdvance = false;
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
