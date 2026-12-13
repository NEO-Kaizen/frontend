import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	PRIORITIZATION_SUGGESTION_JUSTIFICATION,
	__resetPrioritizationSuggestionMockScenario,
	__setPrioritizationSuggestionMockScenario,
	suggestPrioritizationMock
} from './prioritization.mock';

describe('suggestPrioritizationMock', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		__resetPrioritizationSuggestionMockScenario();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	async function resolveSuggestion(preliminaryComplexity?: string) {
		const promise = suggestPrioritizationMock('PRT-2026-ABCD-0001', {
			triageDraft: preliminaryComplexity ? { preliminaryComplexity } : undefined
		});
		await vi.advanceTimersByTimeAsync(400);
		return promise;
	}

	it('devolve a sugestão completa com a justificativa fixa de 655 caracteres', async () => {
		const response = await resolveSuggestion();

		expect(response.protocol).toBe('PRT-2026-ABCD-0001');
		expect(response.suggestion.criteria).toHaveLength(10);
		expect(response.suggestion.rulesVersion).toBe('rules-v1');
		expect(response.suggestion.justification).toBe(PRIORITIZATION_SUGGESTION_JUSTIFICATION);
		expect(response.suggestion.justification).toHaveLength(655);
		expect(response.suggestion.justification).toContain(
			'complexidade_estimada = preliminaryComplexity (10) + processSteps (5) + systemsUsed (5)'
		);
		expect(response.suggestion.score).toBe(39);
		expect(response.suggestion.classification).toBe('Alta');

		const complexity = response.suggestion.criteria.find(
			(criterion) => criterion.id === 'complexidade_estimada'
		);
		expect(complexity?.sources.map((source) => source.field)).toEqual([
			'preliminaryComplexity',
			'processSteps',
			'systemsUsed'
		]);
	});

	it('usa a complexidade preliminar do rascunho no critério de complexidade', async () => {
		const response = await resolveSuggestion('Complexidade informada na Triagem.');

		const complexity = response.suggestion.criteria.find(
			(criterion) => criterion.id === 'complexidade_estimada'
		);

		expect(complexity).toMatchObject({ note: 5, isDefault: false });
		expect(complexity?.sources).toHaveLength(3);
		expect(response.suggestion.score).toBe(41);
		expect(response.suggestion.classification).toBe('Crítica');
	});

	it('permite simular erro sem alterar o contrato', async () => {
		__setPrioritizationSuggestionMockScenario('error');

		const promise = suggestPrioritizationMock('PRT-2026-ABCD-0001');
		const assertion = expect(promise).rejects.toMatchObject({
			status: 500,
			message:
				'Não foi possível calcular a sugestão de prioridade. Continue preenchendo manualmente.'
		});

		await vi.advanceTimersByTimeAsync(400);
		await assertion;
	});
});
