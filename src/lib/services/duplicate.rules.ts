import type { DuplicateAlertItem, DuplicateCheckResponse } from '$lib/types/duplicate';

// Contrato público do item: allowlist exata de seis chaves. Qualquer chave
// extra devolvida pela API é descartada; nunca chega à UI.
export const DUPLICATE_ITEM_KEYS = [
	'publicId',
	'title',
	'summary',
	'category',
	'status',
	'period'
] as const satisfies readonly (keyof DuplicateAlertItem)[];

const DUPLICATE_PERIOD_PATTERN = /^\d{4}-Q[1-4]$/;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

// Guard + pick em um único passo: o item devolvido tem exatamente as seis
// chaves públicas do contrato.
export function toDuplicateAlertItem(value: unknown): DuplicateAlertItem | null {
	if (!isRecord(value)) return null;

	const hasAllPublicKeys = DUPLICATE_ITEM_KEYS.every((key) => typeof value[key] === 'string');
	if (!hasAllPublicKeys) return null;

	const period = value.period as string;
	if (!DUPLICATE_PERIOD_PATTERN.test(period)) return null;

	return {
		publicId: value.publicId as string,
		title: value.title as string,
		summary: value.summary as string,
		category: value.category as string,
		status: value.status as string,
		period
	};
}

export interface ParsedDuplicateItems {
	items: DuplicateAlertItem[];
	hasInvalidItem: boolean;
}

// O alerta usa a política fail-closed (resposta inteira inválida se qualquer
// item fugir do contrato); o acompanhamento aproveita os itens válidos. A
// política fica explícita no call site de cada audiência.
export function parseDuplicateItems(value: unknown): ParsedDuplicateItems {
	if (!Array.isArray(value)) return { items: [], hasInvalidItem: true };

	const items: DuplicateAlertItem[] = [];
	let hasInvalidItem = false;

	for (const entry of value) {
		const item = toDuplicateAlertItem(entry);
		if (!item) {
			hasInvalidItem = true;
			continue;
		}
		items.push(item);
	}

	return { items, hasInvalidItem };
}

export function parseDuplicateCheckResponse(value: unknown): DuplicateCheckResponse | null {
	if (!isRecord(value)) return null;

	const { confidence, items } = value;
	// `medium` e qualquer outro valor são resposta fora do contrato atual e
	// degradam para avanço no call site do alerta.
	if (confidence !== 'high' && confidence !== 'none') return null;

	const parsed = parseDuplicateItems(items);
	if (parsed.hasInvalidItem) return null;

	return { confidence, items: parsed.items };
}
