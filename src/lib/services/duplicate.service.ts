import { checkDuplicates } from '$lib/api/duplicate.api';
import type { DuplicateAlertItem, DuplicateCheckResponse } from '$lib/types/duplicate';
import type { DemandBlock } from '$lib/types/request';
import { parseDuplicateCheckResponse } from './duplicate.rules';

const HIGH_ALERT_MAX_ITEMS = 3;
const MEDIUM_ALERT_MAX_ITEMS = 5;
const DUPLICATE_CHECK_TIMEOUT_MS = 8_000;

// Resultado da checagem para a UI: o service concentra a política do RF16
// (limites, blocked/warn e o que pode ser memoizado) e a tela apenas decide
// como renderizar cada ação.
export type DuplicateCheckOutcome =
	| { action: 'allow'; shouldMemoize: boolean }
	| { action: 'warn'; items: DuplicateAlertItem[] }
	| { action: 'block'; items: DuplicateAlertItem[] };

function toOutcome(response: DuplicateCheckResponse): DuplicateCheckOutcome {
	if (response.confidence === 'none' || response.items.length === 0) {
		return { action: 'allow', shouldMemoize: true };
	}

	if (response.confidence === 'high') {
		return {
			action: 'block',
			items: response.items.slice(0, HIGH_ALERT_MAX_ITEMS)
		};
	}

	return {
		action: 'warn',
		items: response.items.slice(0, MEDIUM_ALERT_MAX_ITEMS)
	};
}

// O RF16 apenas alerta: falha, timeout ou resposta fora do contrato degradam
// para `allow` e nunca bloqueiam o avanço da aba de Demanda.
export async function checkDemandDuplicates(demand: DemandBlock): Promise<DuplicateCheckOutcome> {
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), DUPLICATE_CHECK_TIMEOUT_MS);

	try {
		const response: unknown = await checkDuplicates(demand, undefined, controller.signal);
		const parsed = parseDuplicateCheckResponse(response);

		return parsed ? toOutcome(parsed) : { action: 'allow', shouldMemoize: false };
	} catch {
		return { action: 'allow', shouldMemoize: false };
	} finally {
		clearTimeout(timeout);
	}
}
