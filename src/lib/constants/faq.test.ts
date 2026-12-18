import { describe, expect, it } from 'vitest';
import { FAQ_CATEGORIES, normalizeFaqText } from './faq';

describe('FAQ content', () => {
	it('has categories and questions with unique ids', () => {
		expect(FAQ_CATEGORIES.length).toBeGreaterThan(0);

		const categoryIds = new Set<string>();
		const itemIds = new Set<string>();

		for (const category of FAQ_CATEGORIES) {
			expect(category.id.trim()).not.toBe('');
			expect(category.title.trim()).not.toBe('');
			expect(category.description.trim()).not.toBe('');
			expect(category.items.length).toBeGreaterThan(0);
			expect(categoryIds.has(category.id)).toBe(false);
			categoryIds.add(category.id);

			for (const item of category.items) {
				expect(item.id.trim()).not.toBe('');
				expect(item.question.trim()).not.toBe('');
				expect(item.answer.trim()).not.toBe('');
				expect(itemIds.has(item.id)).toBe(false);
				itemIds.add(item.id);
			}
		}
	});
});

describe('normalizeFaqText', () => {
	it('normalizes case and accents for search', () => {
		expect(normalizeFaqText('  Protoc\u00f3lo  ')).toBe('protocolo');
		expect(normalizeFaqText('Acompanhamento')).toBe('acompanhamento');
	});
});

describe('FAQ search behavior', () => {
	it('finds questions by keyword from question, answer or tags', () => {
		const query = normalizeFaqText('protocolo');
		const matches = FAQ_CATEGORIES.flatMap((category) =>
			category.items.filter((item) => {
				const haystack = normalizeFaqText(
					`${item.question} ${item.answer} ${(item.tags ?? []).join(' ')}`
				);
				return haystack.includes(query);
			})
		);

		expect(matches.length).toBeGreaterThan(0);
		expect(matches.some((item) => item.id === 'protocolo-o-que-e')).toBe(true);
	});
});
