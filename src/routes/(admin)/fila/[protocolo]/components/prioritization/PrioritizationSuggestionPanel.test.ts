import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import { PRIORITIZATION_SUGGESTION_FIXTURE } from '$lib/mocks/prioritization-suggestion.fixture.mock';
import type { CriterionNotes } from '$lib/types/prioritization';
import PrioritizationSuggestionPanel from './PrioritizationSuggestionPanel.svelte';

function renderPanel(
	existingNotes: CriterionNotes = {},
	existingJustification = '',
	hasExistingEvaluation = false
) {
	const onAccept = vi.fn();
	const onDiscard = vi.fn();

	render(PrioritizationSuggestionPanel, {
		props: {
			suggestion: PRIORITIZATION_SUGGESTION_FIXTURE,
			existingEvaluation: {
				notes: existingNotes,
				justification: existingJustification,
				hasSavedEvaluation: hasExistingEvaluation
			},
			onAccept,
			onDiscard
		}
	});

	return { onAccept, onDiscard };
}

describe('PrioritizationSuggestionPanel', () => {
	it('mostra score, classificação, selo, notas, sinais e justificativa', () => {
		renderPanel();

		expect(screen.getByRole('heading', { name: 'Sugestão de prioridade' })).toBeInTheDocument();
		expect(screen.getByText('Automática')).toBeInTheDocument();
		expect(screen.getByText('Não vinculativa')).toBeInTheDocument();
		expect(screen.getByText('35')).toBeInTheDocument();
		expect(screen.getByText('Classificação: Alta')).toBeInTheDocument();
		expect(screen.getByText('Nota 4')).toBeInTheDocument();
		expect(screen.getAllByText('Padrão').length).toBeGreaterThanOrEqual(2);
		expect(screen.getByText(/Sem sinal de evidência; nota neutra 3\./)).toBeInTheDocument();
		expect(screen.getByText(/Sinal ausente; sinal neutro 3\./)).toBeInTheDocument();
		expect(screen.getByText('sinal 4')).toBeInTheDocument();
		expect(screen.getByText('Justificativa fixa das regras v1.')).toBeInTheDocument();
		expect(screen.getByText('Regras: rules-v1')).toBeInTheDocument();
	});

	it('aceita a sugestão direto quando não há notas preenchidas', async () => {
		const { onAccept, onDiscard } = renderPanel();

		await fireEvent.click(screen.getByRole('button', { name: 'Aceitar sugestão' }));

		expect(onAccept).toHaveBeenCalledTimes(1);
		expect(onDiscard).not.toHaveBeenCalled();
	});

	it('pede confirmação antes de substituir notas existentes', async () => {
		const { onAccept } = renderPanel({ impacto_operacional: 2 });

		await fireEvent.click(screen.getByRole('button', { name: 'Aceitar sugestão' }));
		expect(onAccept).not.toHaveBeenCalled();

		// O jsdom não implementa `showModal()`; o conteúdo do diálogo continua no
		// DOM e o clique segue o fluxo real do componente.
		const confirmButton = screen.getByText('Substituir notas').closest('button');
		expect(confirmButton).not.toBeNull();
		await fireEvent.click(confirmButton as HTMLButtonElement);

		await waitFor(() => expect(onAccept).toHaveBeenCalledTimes(1));
	});

	it('pede confirmação quando há avaliação salva mesmo sem notas carregadas', async () => {
		const { onAccept } = renderPanel({}, '', true);

		await fireEvent.click(screen.getByRole('button', { name: 'Aceitar sugestão' }));
		expect(onAccept).not.toHaveBeenCalled();
		expect(screen.getByText('Substituir notas existentes?')).toBeInTheDocument();

		const confirmButton = screen.getByText('Substituir notas').closest('button');
		expect(confirmButton).not.toBeNull();
		await fireEvent.click(confirmButton as HTMLButtonElement);

		await waitFor(() => expect(onAccept).toHaveBeenCalledTimes(1));
	});

	it('pede confirmação antes de substituir justificativa existente', async () => {
		const { onAccept } = renderPanel({}, 'Justificativa manual');

		await fireEvent.click(screen.getByRole('button', { name: 'Aceitar sugestão' }));
		expect(onAccept).not.toHaveBeenCalled();
		expect(screen.getByText('Substituir justificativa existente?')).toBeInTheDocument();

		const confirmButton = screen.getByText('Substituir justificativa').closest('button');
		expect(confirmButton).not.toBeNull();
		await fireEvent.click(confirmButton as HTMLButtonElement);

		await waitFor(() => expect(onAccept).toHaveBeenCalledTimes(1));
	});

	it('pede confirmação e cita notas e justificativa quando ambos existem', async () => {
		const { onAccept } = renderPanel({ impacto_operacional: 2 }, 'Justificativa manual');

		await fireEvent.click(screen.getByRole('button', { name: 'Aceitar sugestão' }));
		expect(onAccept).not.toHaveBeenCalled();
		expect(screen.getByText('Substituir notas e justificativa existentes?')).toBeInTheDocument();

		const confirmButton = screen.getByText('Substituir notas e justificativa').closest('button');
		expect(confirmButton).not.toBeNull();
		await fireEvent.click(confirmButton as HTMLButtonElement);

		await waitFor(() => expect(onAccept).toHaveBeenCalledTimes(1));
	});

	it('cancela a substituição sem alterar as notas', async () => {
		const { onAccept } = renderPanel({ impacto_operacional: 2 });

		await fireEvent.click(screen.getByRole('button', { name: 'Aceitar sugestão' }));
		const cancelButton = screen.getByText('Cancelar').closest('button');
		expect(cancelButton).not.toBeNull();
		await fireEvent.click(cancelButton as HTMLButtonElement);

		expect(onAccept).not.toHaveBeenCalled();
	});

	it('descarta a sugestão sem aceitar', async () => {
		const { onAccept, onDiscard } = renderPanel();

		await fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));

		expect(onDiscard).toHaveBeenCalledTimes(1);
		expect(onAccept).not.toHaveBeenCalled();
	});

	it('desabilita as ações durante o salvamento', () => {
		render(PrioritizationSuggestionPanel, {
			props: {
				suggestion: PRIORITIZATION_SUGGESTION_FIXTURE,
				existingEvaluation: { notes: {}, justification: '', hasSavedEvaluation: false },
				isSaving: true,
				onAccept: vi.fn(),
				onDiscard: vi.fn()
			}
		});

		expect(screen.getByRole('button', { name: 'Aceitar sugestão' })).toBeDisabled();
		expect(screen.getByRole('button', { name: 'Descartar' })).toBeDisabled();
	});
});
