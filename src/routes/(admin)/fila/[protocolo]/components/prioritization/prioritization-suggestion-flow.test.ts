import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PRIORITIZATION_SUGGESTION_FIXTURE } from '$lib/mocks/prioritization-suggestion.fixture.mock';
import type { PrioritizationSuggestion } from '$lib/types/prioritization';

const service = vi.hoisted(() => ({
	loadPrioritizationSuggestion: vi.fn()
}));

vi.mock('$lib/services/prioritization.service', () => service);

import { createPrioritizationSuggestionFlow } from './prioritization-suggestion-flow.svelte';

function createFlow(
	onAccept = vi.fn(),
	getPreliminaryComplexity?: () => string | undefined,
	getCriteriaIds?: () => readonly string[]
) {
	return {
		onAccept,
		flow: createPrioritizationSuggestionFlow({
			getProtocol: () => 'PRT-2026-ABCD-0001',
			getPreliminaryComplexity,
			getCriteriaIds,
			onAccept
		})
	};
}

describe('createPrioritizationSuggestionFlow', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		service.loadPrioritizationSuggestion.mockResolvedValue({
			ok: true,
			data: PRIORITIZATION_SUGGESTION_FIXTURE
		});
	});

	it('calcula sob demanda e anuncia o resultado', async () => {
		const { flow } = createFlow();

		const request = flow.suggest();

		expect(flow.isSuggesting).toBe(true);
		expect(flow.announcement).toBe('Calculando sugestão de prioridade.');

		await request;

		expect(service.loadPrioritizationSuggestion).toHaveBeenCalledWith(
			'PRT-2026-ABCD-0001',
			undefined,
			undefined
		);
		expect(flow.isSuggesting).toBe(false);
		expect(flow.suggestion).toEqual(PRIORITIZATION_SUGGESTION_FIXTURE);
		expect(flow.announcement).toContain('35 de 50');
		expect(flow.announcement).toContain('Alta');
	});

	it('envia a complexidade preliminar lida no clique e relê a cada sugestão', async () => {
		let complexity: string | undefined = 'Complexidade digitada na triagem.';
		const { flow } = createFlow(vi.fn(), () => complexity);

		await flow.suggest();

		expect(service.loadPrioritizationSuggestion).toHaveBeenCalledWith(
			'PRT-2026-ABCD-0001',
			'Complexidade digitada na triagem.',
			undefined
		);

		// Analista edita a Triagem e recalcula: o getter deve refletir o texto novo.
		complexity = 'Complexidade revisada na triagem.';
		await flow.suggest();

		expect(service.loadPrioritizationSuggestion).toHaveBeenLastCalledWith(
			'PRT-2026-ABCD-0001',
			'Complexidade revisada na triagem.',
			undefined
		);
	});

	it('repassa os ids dos critérios ativos para validar a resposta', async () => {
		const criteriaIds = ['impacto_operacional', 'risco_operacional'];
		const { flow } = createFlow(vi.fn(), undefined, () => criteriaIds);

		await flow.suggest();

		expect(service.loadPrioritizationSuggestion).toHaveBeenCalledWith(
			'PRT-2026-ABCD-0001',
			undefined,
			criteriaIds
		);
	});

	it('expõe erro sem bloquear o fluxo manual', async () => {
		service.loadPrioritizationSuggestion.mockResolvedValue({
			ok: false,
			error: { message: 'Falha ao calcular a sugestão.' }
		});
		const { flow } = createFlow();

		await flow.suggest();

		expect(flow.suggestion).toBeNull();
		expect(flow.error).toBe('Falha ao calcular a sugestão.');
		expect(flow.announcement).toContain('Continue preenchendo as notas manualmente.');
	});

	it('aceita a sugestão sem salvar e repassa as notas ao formulário', async () => {
		const onAccept = vi.fn<(suggestion: PrioritizationSuggestion) => void>();
		const { flow } = createFlow(onAccept);
		await flow.suggest();

		flow.accept();

		expect(onAccept).toHaveBeenCalledWith(PRIORITIZATION_SUGGESTION_FIXTURE);
		expect(flow.suggestion).toBeNull();
		expect(flow.announcement).toContain('Sugestão aplicada às notas.');
	});

	it('descarta e continua manualmente limpando o estado da sugestão', async () => {
		const { flow } = createFlow();
		await flow.suggest();

		flow.discard();

		expect(flow.suggestion).toBeNull();
		expect(flow.error).toBe('');
		expect(flow.announcement).toBe('Sugestão descartada.');

		service.loadPrioritizationSuggestion.mockResolvedValue({
			ok: false,
			error: { message: 'Falha.' }
		});
		await flow.suggest();
		flow.continueManually();

		expect(flow.error).toBe('');
		expect(flow.announcement).toBe('Preenchimento manual disponível.');
	});

	it('ignora resposta atrasada após reset', async () => {
		let resolveRequest!: (value: unknown) => void;
		service.loadPrioritizationSuggestion.mockImplementation(
			() =>
				new Promise((resolve) => {
					resolveRequest = resolve;
				})
		);
		const { flow } = createFlow();

		const request = flow.suggest();
		flow.reset();
		resolveRequest({ ok: true, data: PRIORITIZATION_SUGGESTION_FIXTURE });
		await request;

		expect(flow.isSuggesting).toBe(false);
		expect(flow.suggestion).toBeNull();
		expect(flow.announcement).toBe('');
	});
});
