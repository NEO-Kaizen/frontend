import { describe, expect, it } from 'vitest';
import { DEFAULT_STATUSES } from '$lib/config/portal-defaults';
import {
	isRestrictedStatus,
	isTerminalStatus,
	isTriageExitStatus,
	mappingConclusionOptions,
	triageExitOptions
} from './status';

describe('opções de status derivadas do catálogo', () => {
	it('oferece Duplicada (19) como saída de Triagem e não como conclusão de Mapeamento', () => {
		expect(triageExitOptions(DEFAULT_STATUSES)).toContainEqual({ value: '19', label: 'Duplicada' });
		expect(mappingConclusionOptions(DEFAULT_STATUSES).some((option) => option.value === '19')).toBe(
			false
		);
	});

	it('reconhece o 19 como saída de Triagem terminal e não restrita', () => {
		expect(isTriageExitStatus(19, DEFAULT_STATUSES)).toBe(true);
		expect(isTerminalStatus(19, DEFAULT_STATUSES)).toBe(true);
		expect(isRestrictedStatus(19, DEFAULT_STATUSES)).toBe(false);
	});
});
