import { checkDuplicates } from '$lib/api/duplicate.api';
import type { DuplicateAlertItem, DuplicateCheckResponse } from '$lib/types/duplicate';
import type { DemandBlock } from '$lib/types/request';

const HIGH_ALERT_MAX_ITEMS = 3;
const MEDIUM_ALERT_MAX_ITEMS = 5;
const DUPLICATE_CHECK_TIMEOUT_MS = 8_000;
const DUPLICATE_PERIOD_PATTERN = /^\d{4}-Q[1-4]$/;

// Resultado da checagem para a UI: o service concentra a política do RF16
// (limites, blocked/warn e o que pode ser memoizado) e a tela apenas decide
// como renderizar cada ação.
export type DuplicateCheckOutcome =
	| { action: 'allow'; shouldMemoize: boolean }
	| { action: 'warn'; items: DuplicateAlertItem[] }
	| { action: 'block'; items: DuplicateAlertItem[] };

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

// Guard + pick em um único passo: o item devolvido tem exatamente as seis
// chaves públicas do contrato; qualquer chave extra da API é descartada.
function toDuplicateAlertItem(value: unknown): DuplicateAlertItem | null {
	if (!isRecord(value)) return null;

	const { publicId, title, summary, category, status, period } = value;

	if (
		typeof publicId !== 'string' ||
		typeof title !== 'string' ||
		typeof summary !== 'string' ||
		typeof category !== 'string' ||
		typeof status !== 'string' ||
		typeof period !== 'string' ||
		!DUPLICATE_PERIOD_PATTERN.test(period)
	) {
		return null;
	}

	return { publicId, title, summary, category, status, period };
}

function parseDuplicateCheckResponse(value: unknown): DuplicateCheckResponse | null {
	if (!isRecord(value)) return null;

	const { confidence, items } = value;

	if (confidence !== 'high' && confidence !== 'medium' && confidence !== 'none') return null;
	if (!Array.isArray(items)) return null;

	const parsedItems: DuplicateAlertItem[] = [];
	for (const item of items) {
		const parsedItem = toDuplicateAlertItem(item);
		if (!parsedItem) return null;
		parsedItems.push(parsedItem);
	}

	return { confidence, items: parsedItems };
}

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
