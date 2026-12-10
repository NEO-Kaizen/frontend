import { describe, expect, it } from 'vitest';
import { formatDuration, formatOptionalDuration } from './durations';

describe('formatOptionalDuration', () => {
	it('exibe --- quando não há amostra', () => {
		expect(formatOptionalDuration(null)).toBe('---');
	});

	it('formata como formatDuration quando há valor', () => {
		const value = 2 * 86_400_000 + 3 * 3_600_000;
		expect(formatOptionalDuration(value)).toBe(formatDuration(value));
		expect(formatOptionalDuration(value)).toBe('2 d 3 h');
	});
});
