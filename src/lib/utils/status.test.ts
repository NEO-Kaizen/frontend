import { describe, expect, it } from 'vitest';
import { DEFAULT_STATUSES } from '$lib/config/portal-defaults';
import {
	isClosingStatus,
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
		expect(isClosingStatus('Duplicada', DEFAULT_STATUSES)).toBe(true);
		expect(isRestrictedStatus(19, DEFAULT_STATUSES)).toBe(false);

		const renamed = DEFAULT_STATUSES.map((status) =>
			status.id === 19 ? { ...status, name: 'Demanda repetida' } : status
		);
		expect(isClosingStatus('Demanda repetida', renamed)).toBe(true);
	});

	it('reflete renomear, desativar e restringir o 19 nas opções de Triagem', () => {
		const renamed = DEFAULT_STATUSES.map((status) =>
			status.id === 19 ? { ...status, name: 'Demanda repetida' } : status
		);
		expect(triageExitOptions(renamed)).toContainEqual({
			value: '19',
			label: 'Demanda repetida'
		});

		const disabled = renamed.map((status) =>
			status.id === 19 ? { ...status, isActive: false } : status
		);
		expect(triageExitOptions(disabled).some((option) => option.value === '19')).toBe(false);

		const restricted = renamed.map((status) =>
			status.id === 19 ? { ...status, isRestricted: true } : status
		);
		expect(triageExitOptions(restricted).some((option) => option.value === '19')).toBe(false);

		const free = renamed.map((status) =>
			status.id === 19 ? { ...status, triageMode: 'free' as const } : status
		);
		expect(triageExitOptions(free).some((option) => option.value === '19')).toBe(false);
	});
});
