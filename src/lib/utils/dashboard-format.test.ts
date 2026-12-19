import { describe, expect, it } from 'vitest';
import {
	EMPTY_VALUE,
	formatOptionalDuration,
	formatCount,
	formatGranularityLabel,
	formatPeriodLabel,
	formatPeriodRange,
	formatRate
} from '$lib/utils/dashboard-format';

const HOUR_MS = 3_600_000;

describe('formatação dos indicadores do dashboard', () => {
	describe('valores sem base de cálculo', () => {
		it.each([
			['contagem', formatCount],
			['taxa', formatRate],
			['duração opcional', formatOptionalDuration]
		])('exibe "—" para %s nula, nunca zero', (_label, format) => {
			expect(format(null)).toBe(EMPTY_VALUE);
		});
	});

	it('formata contagens com separador de milhar', () => {
		expect(formatCount(0)).toBe('0');
		expect(formatCount(1234)).toBe('1.234');
	});

	it('formata taxas como percentual com até 1 casa decimal', () => {
		expect(formatRate(0)).toBe('0%');
		expect(formatRate(0.8214)).toBe('82,1%');
		expect(formatRate(1)).toBe('100%');
	});

	it('formata durações médias no mesmo padrão do tempo por status', () => {
		expect(formatOptionalDuration(0)).toBe('0 min');
		expect(formatOptionalDuration(51 * HOUR_MS)).toBe('2 d 3 h');
	});

	describe('rótulos de período', () => {
		it('usa dia/mês para dia e para semana', () => {
			expect(formatPeriodLabel('2026-10-05', 'day')).toBe('05/10');
			expect(formatPeriodLabel('2026-10-05', 'week')).toBe('05/10');
		});

		it('usa mês abreviado e ano para mês', () => {
			expect(formatPeriodLabel('2026-10', 'month')).toBe('out/2026');
			expect(formatPeriodLabel('2027-01', 'month')).toBe('jan/2027');
		});

		it('mantém o valor original quando está fora do formato esperado', () => {
			expect(formatPeriodLabel('2026', 'day')).toBe('2026');
			expect(formatPeriodLabel('2026-13', 'month')).toBe('2026-13');
		});

		it('descreve o período efetivo pela data UTC', () => {
			expect(formatPeriodRange('2026-10-01T00:00:00.000Z', '2026-10-31T23:59:59.999Z')).toBe(
				'01/10/2026 a 31/10/2026'
			);
		});

		it('descreve o agrupamento', () => {
			expect(formatGranularityLabel('day')).toBe('por dia');
			expect(formatGranularityLabel('week')).toBe('por semana');
			expect(formatGranularityLabel('month')).toBe('por mês');
		});
	});
});
