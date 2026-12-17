import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { PRIORITIZATION_SUGGESTION_FIXTURE } from '$lib/mocks/prioritization-suggestion.fixture.mock';
import PrioritizationSuggestionPanel from './PrioritizationSuggestionPanel.svelte';

describe('PrioritizationSuggestionPanel', () => {
	it('mostra score, classificação, selos e legenda sem duplicar notas, sinais, justificativa ou ações', () => {
		render(PrioritizationSuggestionPanel, {
			props: { suggestion: PRIORITIZATION_SUGGESTION_FIXTURE }
		});

		expect(screen.getByRole('heading', { name: 'Sugestão de prioridade' })).toBeInTheDocument();
		expect(screen.getByText('Automática')).toBeInTheDocument();
		expect(screen.getByText('Não vinculativa')).toBeInTheDocument();
		expect(screen.getByText('35')).toBeInTheDocument();
		expect(screen.getByText('· Alta')).toBeInTheDocument();
		expect(screen.getByText('Roxo: nota sugerida')).toBeInTheDocument();
		expect(screen.getByText('Azul preenchido: sua escolha')).toBeInTheDocument();
		expect(
			screen.queryByText(PRIORITIZATION_SUGGESTION_FIXTURE.justification)
		).not.toBeInTheDocument();
		expect(screen.queryByRole('heading', { name: 'Notas por critério' })).not.toBeInTheDocument();
		expect(screen.queryByRole('heading', { name: 'Sinais e pesos' })).not.toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Aceitar sugestão' })).not.toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Descartar' })).not.toBeInTheDocument();
		expect(screen.getByText('Regras: rules-v1')).toBeInTheDocument();
	});
});
