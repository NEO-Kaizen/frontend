import { describe, expect, it } from 'vitest';
import { formatSliceLegend, shouldLabelSlice } from './chart-doughnut';

describe('formatSliceLegend', () => {
	it('mostra quantidade e percentual da fatia', () => {
		expect(formatSliceLegend('Alta', 12, 48)).toBe('Alta: 12 (25%)');
	});

	it('omite o percentual quando o total é zero', () => {
		expect(formatSliceLegend('Alta', 0, 0)).toBe('Alta: 0');
	});
});

describe('shouldLabelSlice', () => {
	it('escreve o número só nas fatias com espaço para o texto', () => {
		expect(shouldLabelSlice(6, 100)).toBe(true);
		expect(shouldLabelSlice(5, 100)).toBe(false);
	});

	it('não escreve números quando não há total', () => {
		expect(shouldLabelSlice(0, 0)).toBe(false);
	});
});
