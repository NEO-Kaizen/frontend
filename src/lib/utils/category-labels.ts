import { CATEGORY_OPTIONS } from '$lib/types/request';

// Rótulo de exibição por categoria. O nome original continua sendo o valor
// enviado à API/configuração; isto só muda o texto mostrado na interface.
const CATEGORY_LABELS = new Map<string, string>(
	CATEGORY_OPTIONS.map((option) => [option.value, option.label])
);

/**
 * Resolve o rótulo exibido para uma categoria. Nomes fora do catálogo
 * (personalizados pelo admin ou legados) são mantidos como estão.
 */
export function categoryLabel(name: string): string {
	return CATEGORY_LABELS.get(name) ?? name;
}
