import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	PRIORITIZATION_SUGGESTION_JUSTIFICATION,
	__resetPrioritizationSuggestionMockScenario,
	__setPrioritizationSuggestionMockScenario,
	getSavedPrioritizationJustification,
	getSavedPrioritizationNotes,
	savePrioritizationMock,
	suggestPrioritizationMock
} from './prioritization.mock';

describe('suggestPrioritizationMock', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		__resetPrioritizationSuggestionMockScenario();
		sessionStorage.clear();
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

	it('devolve a sugestão completa com justificativa natural', async () => {
		const response = await resolveSuggestion();

		expect(response.protocol).toBe('PRT-2026-ABCD-0001');
		expect(response.suggestion.criteria).toHaveLength(10);
		expect(response.suggestion.rulesVersion).toBe('rules-v1');
		expect(response.suggestion.justification).toBe(PRIORITIZATION_SUGGESTION_JUSTIFICATION);
		expect(response.suggestion.justification).toContain('A prioridade sugerida é Alta (39 de 50).');
		expect(response.suggestion.justification).not.toContain('operationalImpact');
		expect(response.suggestion.justification.length).toBeLessThanOrEqual(1_000);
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

	it('converte o rótulo de complexidade da mesma forma que as regras v1', async () => {
		const cases = [
			{ text: 'Baixa — ajuste simples', score: 1, total: 37 },
			{ text: 'Média — integração moderada', score: 3, total: 39 },
			{ text: 'Alta — integração relevante', score: 4, total: 40 },
			{ text: 'Crítica — integração complexa', score: 5, total: 41 }
		];

		for (const item of cases) {
			const response = await resolveSuggestion(item.text);
			const complexity = response.suggestion.criteria.find(
				(criterion) => criterion.id === 'complexidade_estimada'
			);
			const source = complexity?.sources.find((signal) => signal.field === 'preliminaryComplexity');

			expect(complexity).toMatchObject({ isDefault: false });
			expect(source).toMatchObject({ score: item.score, isDefault: false });
			expect(response.suggestion.score).toBe(item.total);
		}
	});

	it('aplica o maior rótulo quando o texto cita mais de um', async () => {
		const response = await resolveSuggestion('Complexidade baixa, mas crítica.');

		const complexity = response.suggestion.criteria.find(
			(criterion) => criterion.id === 'complexidade_estimada'
		);
		const source = complexity?.sources.find((signal) => signal.field === 'preliminaryComplexity');

		expect(source).toMatchObject({ score: 5, isDefault: false });
		expect(complexity).toMatchObject({ note: 5, isDefault: false });
	});

	it('texto não vazio sem rótulo vale nota 3 com evidência (não padrão)', async () => {
		const response = await resolveSuggestion('Complexidade informada na Triagem.');

		const complexity = response.suggestion.criteria.find(
			(criterion) => criterion.id === 'complexidade_estimada'
		);
		const source = complexity?.sources.find((signal) => signal.field === 'preliminaryComplexity');

		expect(source).toMatchObject({ score: 3, isDefault: false });
		expect(complexity).toMatchObject({ note: 3, isDefault: false });
		expect(response.suggestion.score).toBe(39);
		expect(response.suggestion.classification).toBe('Alta');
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

describe('persistência do mock de priorização', () => {
	beforeEach(() => {
		sessionStorage.clear();
	});

	it('mantém notas e justificativa salvas após recarregar os módulos do browser', async () => {
		const protocol = 'PRT-2026-ABCD-0001';
		const notes = { impacto_operacional: 4 as const, urgencia: 5 as const };

		await savePrioritizationMock(protocol, notes, '  Justificativa salva  ');
		vi.resetModules();
		const reloaded = await import('./prioritization.mock');

		expect(reloaded.getSavedPrioritizationNotes(protocol)).toEqual(notes);
		expect(reloaded.getSavedPrioritizationJustification(protocol)).toBe('Justificativa salva');
		expect(getSavedPrioritizationNotes(protocol)).toEqual(notes);
		expect(getSavedPrioritizationJustification(protocol)).toBe('Justificativa salva');
	});
});
