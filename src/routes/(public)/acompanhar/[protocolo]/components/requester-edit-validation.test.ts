import { describe, expect, it } from 'vitest';
import type { RequesterEditDraft } from './requester-edit-validation';
import { validateRequesterEditDraft } from './requester-edit-validation';

function localDateOffset(offset: number): string {
	const date = new Date();
	date.setDate(date.getDate() + offset);
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function validDraft(desiredDeadline: string): RequesterEditDraft {
	return {
		requester: {
			area: 'Operações',
			department: '',
			manager: 'Carlos Mendes',
			additionalContact: ''
		},
		demand: {
			title: 'Automatizar processo',
			requestType: 'Automação',
			category: 'Automação',
			processName: 'Fechamento mensal',
			description: 'Descrição do processo.',
			problem: 'Problema atual.',
			expectedResult: 'Resultado esperado.',
			justification: 'Justificativa da solicitação.'
		},
		operational: {
			processDescription: 'Descrição operacional.',
			processSteps: 'Etapas do processo.',
			systemsUsed: 'Sistema interno',
			executionFrequency: 'Mensal',
			volumetry: '100',
			peopleInvolved: '2',
			averageExecutionTime: '1 hora',
			monthlyEffortHours: '2',
			hasManualControls: false,
			mainRisks: 'Riscos operacionais.',
			clientImpact: 'Impacto no cliente.',
			operationalImpact: 'Baixo',
			desiredDeadline,
			perceivedCriticality: 'Baixa'
		},
		complementary: {
			hasProcessDocumentation: false,
			hasSimilarSolution: false,
			dependsOnOtherAreas: false,
			handlesRestrictedInfo: false,
			additionalNotes: ''
		}
	};
}

describe('validateRequesterEditDraft — prazo desejado', () => {
	it('permite manter o prazo antigo vencido', () => {
		const oldDeadline = localDateOffset(-2);

		expect(validateRequesterEditDraft(validDraft(oldDeadline), oldDeadline)).not.toHaveProperty(
			'operational.desiredDeadline'
		);
	});

	it('rejeita quando o prazo é alterado para uma data passada', () => {
		const originalDeadline = localDateOffset(2);
		const changedDeadline = localDateOffset(-1);

		expect(
			validateRequesterEditDraft(validDraft(changedDeadline), originalDeadline)
		).toHaveProperty('operational.desiredDeadline', 'Informe uma data igual ou posterior a hoje.');
	});
});
