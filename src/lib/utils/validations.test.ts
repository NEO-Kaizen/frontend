import { describe, expect, it } from 'vitest';
import { isDuration, isIsoDate, isRecord } from '$lib/utils/validations';

describe('validação de payloads da API', () => {
	it('isRecord aceita só objetos simples', () => {
		expect(isRecord({})).toBe(true);
		expect(isRecord([])).toBe(false);
		expect(isRecord(null)).toBe(false);
		expect(isRecord('x')).toBe(false);
	});

	it('isIsoDate aceita ISO 8601 UTC com 0 a 3 casas de milissegundos', () => {
		expect(isIsoDate('2026-11-20T14:22:45Z')).toBe(true);
		expect(isIsoDate('2026-11-20T14:22:45.7Z')).toBe(true);
		expect(isIsoDate('2026-11-20T14:22:45.736Z')).toBe(true);
	});

	it('isIsoDate rejeita datas inexistentes, sem UTC ou fora do formato', () => {
		expect(isIsoDate('2026-02-30T10:00:00Z')).toBe(false);
		expect(isIsoDate('2026-11-20T14:22:45-03:00')).toBe(false);
		expect(isIsoDate('2026-11-20')).toBe(false);
		expect(isIsoDate(1_700_000_000_000)).toBe(false);
	});

	it('isDuration aceita só inteiros não negativos', () => {
		expect(isDuration(0)).toBe(true);
		expect(isDuration(3_600_000)).toBe(true);
		expect(isDuration(-1)).toBe(false);
		expect(isDuration(1.5)).toBe(false);
		expect(isDuration('10')).toBe(false);
	});
});
