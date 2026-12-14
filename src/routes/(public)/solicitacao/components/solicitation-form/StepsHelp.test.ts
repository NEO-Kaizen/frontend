import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { SOLICITATION_HELP } from '$lib/constants/solicitation-help';
import type { ComplementaryData, IdentificationData, OperationalData } from '$lib/types/request';
import StepComplementary from './StepComplementary.svelte';
import StepIdentification from './StepIdentification.svelte';
import StepOperational from './StepOperational.svelte';

// Cobre as etapas que não tinham teste de caminho real, garantindo que os
// spreads de SOLICITATION_HELP chegam à tela e que apoio/tooltip não são
// trocados entre campos diferentes.
const identification: IdentificationData = {
	fullName: '',
	corporateEmail: '',
	area: '',
	department: '',
	manager: '',
	additionalContact: ''
};

const operational: OperationalData = {
	processDescription: '',
	processSteps: '',
	systemsUsed: '',
	executionFrequency: '',
	volumetry: '',
	peopleInvolved: '',
	averageExecutionTime: '',
	monthlyEffortHours: '',
	hasManualControls: '',
	hasManualControlsDetail: '',
	mainRisks: '',
	clientImpact: '',
	operationalImpact: '',
	desiredDeadline: '',
	perceivedCriticality: ''
};

const complementary: ComplementaryData = {
	hasProcessDocumentation: '',
	hasProcessDocumentationDetail: '',
	hasSimilarSolution: '',
	hasSimilarSolutionDetail: '',
	dependsOnOtherAreas: '',
	dependsOnOtherAreasDetail: '',
	handlesRestrictedInfo: '',
	handlesRestrictedInfoDetail: '',
	additionalNotes: '',
	files: [],
	preferredSchedule: []
};

describe('textos de apoio nas etapas do formulário (RF05)', () => {
	it('Identificação exibe apoio nos campos obrigatórios e tooltip no e-mail', () => {
		render(StepIdentification, { props: { data: identification } });

		const fullName = screen.getByLabelText('Nome completo');
		expect(fullName).toHaveAccessibleDescription(SOLICITATION_HELP.identification.fullName.support);
		expect(screen.getByText(SOLICITATION_HELP.identification.fullName.support)).toBeInTheDocument();

		expect(screen.getByLabelText('Área do solicitante')).toHaveAccessibleDescription(
			SOLICITATION_HELP.identification.area.support
		);
		expect(screen.getByLabelText('Gestor responsável')).toHaveAccessibleDescription(
			SOLICITATION_HELP.identification.manager.support
		);

		const trigger = screen.getByRole('button', { name: 'Ajuda sobre E-mail corporativo' });
		expect(trigger).toHaveAttribute('aria-describedby');
		expect(
			screen.getByText(SOLICITATION_HELP.identification.corporateEmail.info)
		).toBeInTheDocument();
	});

	it('Operacional exibe apoio e tooltip no mesmo campo crítico', () => {
		render(StepOperational, { props: { data: operational } });

		const input = screen.getByLabelText('Volumetria aproximada');
		expect(input).toHaveAccessibleDescription(SOLICITATION_HELP.operational.volumetry.support);
		expect(screen.getByText(SOLICITATION_HELP.operational.volumetry.support)).toBeInTheDocument();

		const trigger = screen.getByRole('button', { name: 'Ajuda sobre Volumetria aproximada' });
		expect(trigger).toHaveAttribute('aria-describedby');
		expect(screen.getByText(SOLICITATION_HELP.operational.volumetry.info)).toBeInTheDocument();
	});

	it('Complementar exibe apoio no detalhe e tooltip na pergunta correspondente', () => {
		render(StepComplementary, { props: { data: complementary } });

		const detail = screen.getByLabelText('Detalhes da documentação');
		expect(detail).toHaveAccessibleDescription(
			SOLICITATION_HELP.complementary.hasProcessDocumentationDetail.support
		);

		const trigger = screen.getByRole('button', {
			name: 'Ajuda sobre Existe documentação do processo?'
		});
		expect(trigger).toHaveAttribute('aria-describedby');
		expect(
			screen.getByText(SOLICITATION_HELP.complementary.hasProcessDocumentation.info)
		).toBeInTheDocument();
	});
});
