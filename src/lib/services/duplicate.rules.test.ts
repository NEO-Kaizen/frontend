import { describe, expect, it } from 'vitest';
import type { DuplicateAlertItem } from '$lib/types/duplicate';
import {
	DUPLICATE_ITEM_KEYS,
	parseDuplicateCheckResponse,
	parseDuplicateItems,
	toDuplicateAlertItem
} from './duplicate.rules';

const validItem: DuplicateAlertItem = {
	publicId: '8f14e45f-ea3a-4b2c-9c1d-1f7a5e6b2c90',
	title: 'Automatizar conciliação bancária',
	summary: 'Conferência de extratos e lançamentos com trilha de auditoria.',
	category: 'Automação',
	status: 'Concluída',
	period: '2026-Q4'
};

describe('duplicate.rules', () => {
	it('mantém apenas as seis chaves públicas do contrato', () => {
		const parsed = toDuplicateAlertItem({
			...validItem,
			protocol: 'MAAT-ABCD-1234',
			score: 0.93,
			total: 12
		});

		expect(parsed).toEqual(validItem);
		expect(Object.keys(parsed ?? {}).sort()).toEqual([...DUPLICATE_ITEM_KEYS].sort());
	});

	it('rejeita item com período fora do contrato', () => {
		expect(toDuplicateAlertItem({ ...validItem, period: '2026-Q9' })).toBeNull();
	});

	it('separa itens válidos de inválidos no acompanhamento', () => {
		const parsed = parseDuplicateItems([validItem, { ...validItem, publicId: 1 }]);

		expect(parsed.items).toEqual([validItem]);
		expect(parsed.hasInvalidItem).toBe(true);
	});

	it('rejeita a resposta inteira do alerta quando há item inválido', () => {
		expect(
			parseDuplicateCheckResponse({
				confidence: 'high',
				items: [validItem, { ...validItem, period: '2026-Q9' }]
			})
		).toBeNull();
	});

	it('aceita a resposta sem resultados', () => {
		expect(parseDuplicateCheckResponse({ confidence: 'none', items: [] })).toEqual({
			confidence: 'none',
			items: []
		});
	});

	it('rejeita medium e qualquer confidence fora do contrato', () => {
		expect(parseDuplicateCheckResponse({ confidence: 'medium', items: [validItem] })).toBeNull();
		expect(parseDuplicateCheckResponse({ confidence: 'maybe', items: [] })).toBeNull();
	});
});
