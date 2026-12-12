import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { SOLICITATION_HELP } from '$lib/constants/solicitation-help';
import type { DemandData } from '$lib/types/request';
import StepDemand from './StepDemand.svelte';

// Garante que os textos de apoio/tooltips chegam ao caminho real da tela
// (e não apenas ao componente isolado), evitando o problema de "a mudança só
// alcança o fallback" apontado em revisões anteriores.
const data: DemandData = {
	title: '',
	category: '',
	processName: '',
	requestType: '',
	description: '',
	problem: '',
	justification: '',
	expectedResult: ''
};

describe('StepDemand — textos de apoio (RF05)', () => {
	it('exibe o texto de apoio do título e o liga ao campo real', () => {
		render(StepDemand, { props: { data } });

		const titleInput = screen.getByLabelText('Título resumido da solicitação');

		expect(screen.getByText(SOLICITATION_HELP.demand.title.support)).toBeInTheDocument();
		expect(titleInput).toHaveAccessibleDescription(SOLICITATION_HELP.demand.title.support);
	});

	it('expõe o tooltip de um campo crítico pelo gatilho acessível', () => {
		render(StepDemand, { props: { data } });

		const trigger = screen.getByRole('button', { name: 'Ajuda sobre Tipo de solicitação' });

		expect(trigger).toHaveAttribute('aria-describedby');
		expect(screen.getByText(SOLICITATION_HELP.demand.requestType.info)).toBeInTheDocument();
	});
});
