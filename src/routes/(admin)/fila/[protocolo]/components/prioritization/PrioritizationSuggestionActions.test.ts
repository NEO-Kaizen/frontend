import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import type { CriterionNotes } from '$lib/types/prioritization';
import PrioritizationSuggestionActions from './PrioritizationSuggestionActions.svelte';
import { clickSuggestionDialogButton } from './suggestion-test-utils';

function renderActions(
	existingNotes: CriterionNotes = {},
	existingJustification = '',
	hasExistingEvaluation = false
) {
	const onAccept = vi.fn();
	const onDiscard = vi.fn();

	render(PrioritizationSuggestionActions, {
		props: {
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

describe('PrioritizationSuggestionActions', () => {
	it('aceita a sugestão direto quando não há notas preenchidas', async () => {
		const { onAccept, onDiscard } = renderActions();

		await fireEvent.click(screen.getByRole('button', { name: 'Aceitar sugestão' }));

		expect(onAccept).toHaveBeenCalledTimes(1);
		expect(onDiscard).not.toHaveBeenCalled();
	});

	it('pede confirmação antes de substituir notas existentes', async () => {
		const { onAccept } = renderActions({ impacto_operacional: 2 });

		await fireEvent.click(screen.getByRole('button', { name: 'Aceitar sugestão' }));
		expect(onAccept).not.toHaveBeenCalled();

		await clickSuggestionDialogButton('Substituir notas');

		await waitFor(() => expect(onAccept).toHaveBeenCalledTimes(1));
	});

	it('pede confirmação quando há avaliação salva mesmo sem notas carregadas', async () => {
		const { onAccept } = renderActions({}, '', true);

		await fireEvent.click(screen.getByRole('button', { name: 'Aceitar sugestão' }));
		expect(onAccept).not.toHaveBeenCalled();
		expect(screen.getByText('Substituir notas existentes?')).toBeInTheDocument();

		await clickSuggestionDialogButton('Substituir notas');

		await waitFor(() => expect(onAccept).toHaveBeenCalledTimes(1));
	});

	it('pede confirmação antes de substituir justificativa existente', async () => {
		const { onAccept } = renderActions({}, 'Justificativa manual');

		await fireEvent.click(screen.getByRole('button', { name: 'Aceitar sugestão' }));
		expect(onAccept).not.toHaveBeenCalled();
		expect(screen.getByText('Substituir justificativa existente?')).toBeInTheDocument();

		await clickSuggestionDialogButton('Substituir justificativa');

		await waitFor(() => expect(onAccept).toHaveBeenCalledTimes(1));
	});

	it('pede confirmação e cita notas e justificativa quando ambos existem', async () => {
		const { onAccept } = renderActions({ impacto_operacional: 2 }, 'Justificativa manual');

		await fireEvent.click(screen.getByRole('button', { name: 'Aceitar sugestão' }));
		expect(onAccept).not.toHaveBeenCalled();
		expect(screen.getByText('Substituir notas e justificativa existentes?')).toBeInTheDocument();

		await clickSuggestionDialogButton('Substituir notas e justificativa');

		await waitFor(() => expect(onAccept).toHaveBeenCalledTimes(1));
	});

	it('cancela a substituição sem alterar as notas', async () => {
		const { onAccept } = renderActions({ impacto_operacional: 2 });

		await fireEvent.click(screen.getByRole('button', { name: 'Aceitar sugestão' }));
		await clickSuggestionDialogButton('Cancelar');

		expect(onAccept).not.toHaveBeenCalled();
	});

	it('descarta a sugestão sem aceitar', async () => {
		const { onAccept, onDiscard } = renderActions();

		await fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));

		expect(onDiscard).toHaveBeenCalledTimes(1);
		expect(onAccept).not.toHaveBeenCalled();
	});

	it('desabilita as ações durante o salvamento', () => {
		render(PrioritizationSuggestionActions, {
			props: {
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
