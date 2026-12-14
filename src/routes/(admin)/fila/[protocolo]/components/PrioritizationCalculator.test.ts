import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
	PRIORITIZATION_CRITERIA_FIXTURE,
	PRIORITIZATION_SUGGESTION_FIXTURE
} from '$lib/mocks/prioritization-suggestion.fixture.mock';
import type { PrioritizationResult } from '$lib/types/prioritization';
import PrioritizationCalculator from './PrioritizationCalculator.svelte';
import { clickSuggestionDialogButton } from './prioritization/suggestion-test-utils';

const service = vi.hoisted(() => ({
	loadPrioritizationCriteria: vi.fn(),
	loadPrioritizationSuggestion: vi.fn(),
	submitPrioritization: vi.fn()
}));

const drafts = vi.hoisted(() => ({
	clearPrioritizationDraft: vi.fn(),
	loadPrioritizationDraft: vi.fn(),
	loadPrioritizationFinal: vi.fn(),
	savePrioritizationDraft: vi.fn(),
	savePrioritizationFinal: vi.fn()
}));

vi.mock('$lib/services/prioritization.service', () => service);
vi.mock('$lib/services/prioritization-draft.service', () => drafts);
vi.mock('$lib/states/toast.svelte', () => ({
	toastState: { add: vi.fn() }
}));

const savedResult: PrioritizationResult = { score: 20, maxScore: 50, level: 'Média' };

// Subconjunto com 2 critérios (10 radios em vez de 50) para manter o custo de
// renderização do jsdom baixo; o contrato de 10 critérios é coberto pelo
// fixture compartilhado e pelo teste do service.
const RENDERED_CRITERIA_FIXTURE = PRIORITIZATION_CRITERIA_FIXTURE.slice(0, 2);

function renderCalculator(
	initialNotes: Record<string, 1 | 2 | 3 | 4 | 5> = {},
	preliminaryComplexity?: string
) {
	return render(PrioritizationCalculator, {
		props: {
			protocol: 'PRT-2026-ABCD-0001',
			initialNotes,
			getPreliminaryComplexity:
				preliminaryComplexity === undefined ? undefined : () => preliminaryComplexity
		}
	});
}

async function openSuggestion() {
	const button = await screen.findByRole('button', { name: 'Sugerir prioridade' });
	await fireEvent.click(button);
	await screen.findByRole('heading', { name: 'Sugestão de prioridade' });
}

describe('PrioritizationCalculator — sugestão de prioridade', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		service.loadPrioritizationCriteria.mockResolvedValue({
			ok: true,
			data: RENDERED_CRITERIA_FIXTURE
		});
		service.loadPrioritizationSuggestion.mockResolvedValue({
			ok: true,
			data: PRIORITIZATION_SUGGESTION_FIXTURE
		});
		drafts.loadPrioritizationDraft.mockReturnValue(null);
		drafts.loadPrioritizationFinal.mockReturnValue(null);
	});

	it('envia a complexidade preliminar da Triagem ao sugerir prioridade', async () => {
		renderCalculator({}, 'Complexidade digitada na triagem.');
		await openSuggestion();

		expect(service.loadPrioritizationSuggestion).toHaveBeenCalledWith(
			'PRT-2026-ABCD-0001',
			'Complexidade digitada na triagem.',
			RENDERED_CRITERIA_FIXTURE.map((criterion) => criterion.id)
		);
	});

	it('ao salvar após aceitar, envia notas e justificativa fixa ao submit', async () => {
		service.submitPrioritization.mockResolvedValue({ ok: true, data: savedResult });
		renderCalculator();
		await openSuggestion();

		await fireEvent.click(screen.getByRole('button', { name: 'Aceitar sugestão' }));
		expect(service.submitPrioritization).not.toHaveBeenCalled();

		await fireEvent.click(screen.getByRole('button', { name: 'Salvar notas' }));

		await waitFor(() =>
			expect(service.submitPrioritization).toHaveBeenCalledWith(
				'PRT-2026-ABCD-0001',
				RENDERED_CRITERIA_FIXTURE,
				PRIORITIZATION_SUGGESTION_FIXTURE.notes,
				PRIORITIZATION_SUGGESTION_FIXTURE.justification
			)
		);
	});

	it('aceita a sugestão sem salvar e o descarte mantém as notas aplicadas', async () => {
		renderCalculator();
		await openSuggestion();

		const note4 = screen.getByRole('radio', {
			name: 'Nota 4 para Impacto operacional'
		});
		expect(note4).not.toBeChecked();

		await fireEvent.click(screen.getByRole('button', { name: 'Aceitar sugestão' }));
		expect(note4).toBeChecked();
		expect(service.submitPrioritization).not.toHaveBeenCalled();

		const justification = screen.getByLabelText('Justificativa da sugestão (somente leitura)');
		expect(justification).toHaveValue(PRIORITIZATION_SUGGESTION_FIXTURE.justification);
		expect(justification).toHaveAttribute('readonly');

		await fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
		expect(
			screen.queryByRole('heading', { name: 'Sugestão de prioridade' })
		).not.toBeInTheDocument();
		expect(note4).toBeChecked();
		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Sugerir prioridade' })).toHaveFocus()
		);
	});

	it('confirma antes de substituir notas existentes', async () => {
		renderCalculator({ impacto_operacional: 2 });
		await screen.findByRole('radio', { name: 'Nota 2 para Impacto operacional' });
		await openSuggestion();

		await fireEvent.click(screen.getByRole('button', { name: 'Aceitar sugestão' }));
		expect(
			screen.getByRole('radio', { name: 'Nota 4 para Impacto operacional' })
		).not.toBeChecked();

		await clickSuggestionDialogButton('Substituir notas');

		expect(screen.getByRole('radio', { name: 'Nota 4 para Impacto operacional' })).toBeChecked();
	});

	it('confirma antes de substituir justificativa manual mesmo sem notas', async () => {
		drafts.loadPrioritizationDraft.mockReturnValue({
			notes: {},
			justification: 'Justificativa manual',
			result: null
		});
		renderCalculator();
		await openSuggestion();

		await fireEvent.click(screen.getByRole('button', { name: 'Aceitar sugestão' }));

		expect(screen.getByText('Substituir justificativa existente?')).toBeInTheDocument();
		expect(screen.getByLabelText('Justificativa (opcional)')).toHaveValue('Justificativa manual');

		await clickSuggestionDialogButton('Substituir justificativa');

		const justification = screen.getByLabelText('Justificativa da sugestão (somente leitura)');
		expect(justification).toHaveValue(PRIORITIZATION_SUGGESTION_FIXTURE.justification);
		expect(justification).toHaveAttribute('readonly');
		expect(service.submitPrioritization).not.toHaveBeenCalled();
	});

	it('mostra carregamento e erro sem bloquear o preenchimento manual', async () => {
		let resolveSuggestion!: (value: unknown) => void;
		service.loadPrioritizationSuggestion.mockImplementation(
			() =>
				new Promise((resolve) => {
					resolveSuggestion = resolve;
				})
		);
		renderCalculator();
		await screen.findByRole('radio', { name: 'Nota 1 para Impacto operacional' });

		await fireEvent.click(screen.getByRole('button', { name: 'Sugerir prioridade' }));

		const loadingButton = screen.getByRole('button', { name: 'Calculando sugestão...' });
		expect(loadingButton).toHaveAttribute('aria-busy', 'true');
		await waitFor(() =>
			expect(screen.getByRole('group', { name: 'Ações da sugestão de prioridade' })).toHaveFocus()
		);

		resolveSuggestion({ ok: false, error: { message: 'Falha ao calcular a sugestão.' } });

		await waitFor(() => {
			expect(screen.getByRole('alert')).toHaveTextContent('Falha ao calcular a sugestão.');
		});
		expect(
			screen.getByRole('radio', { name: 'Nota 1 para Impacto operacional' })
		).not.toBeDisabled();
		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Tentar novamente' })).toHaveFocus()
		);

		await fireEvent.click(screen.getByRole('button', { name: 'Continuar manualmente' }));
		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Sugerir prioridade' })).toHaveFocus()
		);
	});

	it('restaura a justificativa fixa somente leitura a partir do rascunho', async () => {
		drafts.loadPrioritizationDraft.mockReturnValue({
			notes: { impacto_operacional: 4 },
			justification: PRIORITIZATION_SUGGESTION_FIXTURE.justification,
			result: null,
			isJustificationFromSuggestion: true
		});

		renderCalculator();

		const justification = await screen.findByLabelText(
			'Justificativa da sugestão (somente leitura)'
		);
		expect(justification).toHaveValue(PRIORITIZATION_SUGGESTION_FIXTURE.justification);
		expect(justification).toHaveAttribute('readonly');
	});

	it('confirma quando há avaliação salva mesmo sem notas carregadas', async () => {
		render(PrioritizationCalculator, {
			props: {
				protocol: 'PRT-2026-ABCD-0001',
				existingResult: savedResult
			}
		});
		await openSuggestion();

		await fireEvent.click(screen.getByRole('button', { name: 'Aceitar sugestão' }));

		expect(screen.getByText('Substituir notas existentes?')).toBeInTheDocument();
		expect(service.submitPrioritization).not.toHaveBeenCalled();
	});

	it('mantém o resultado salvo fora da sugestão até o PUT', async () => {
		render(PrioritizationCalculator, {
			props: {
				protocol: 'PRT-2026-ABCD-0001',
				initialNotes: { impacto_operacional: 2 },
				existingResult: savedResult
			}
		});
		await openSuggestion();

		await fireEvent.click(screen.getByRole('button', { name: 'Aceitar sugestão' }));
		await clickSuggestionDialogButton('Substituir notas');

		expect(screen.getByText('SCORE TOTAL').parentElement).toHaveTextContent('—');
	});
});
