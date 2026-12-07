import { describe, expect, it } from 'vitest';
import { CATEGORY_OPTIONS } from '$lib/types/request';
import { categoryLabel } from './category-labels';

describe('categoryLabel', () => {
	it('traduz o rótulo de exibição sem alterar o valor da API', () => {
		expect(categoryLabel('Dashboard ou relatório')).toBe('Painel ou relatório');
		expect(CATEGORY_OPTIONS.find((option) => option.label === 'Painel ou relatório')?.value).toBe(
			'Dashboard ou relatório'
		);
	});

	it('mantém nomes fora do catálogo como estão', () => {
		expect(categoryLabel('Categoria personalizada')).toBe('Categoria personalizada');
		expect(categoryLabel('')).toBe('');
	});

	it('preserva os demais rótulos do catálogo', () => {
		for (const option of CATEGORY_OPTIONS) {
			expect(categoryLabel(option.value)).toBe(option.label);
		}
	});
});
