import { describe, expect, it } from 'vitest';
import type { EditableDraft } from '../../routes/(admin)/fila/[protocolo]/components/solicitation-info/edit-validation';
import { validateEditDraft } from '../../routes/(admin)/fila/[protocolo]/components/solicitation-info/edit-validation';
import type { RequesterEditDraft } from '../../routes/(public)/acompanhar/[protocolo]/components/requester-edit-validation';
import { validateRequesterEditDraft } from '../../routes/(public)/acompanhar/[protocolo]/components/requester-edit-validation';
import {
	REQUESTER_ADDITIONAL_CONTACT_MAX_LENGTH,
	REQUESTER_AREA_MAX_LENGTH,
	REQUESTER_DEPARTMENT_MAX_LENGTH,
	REQUESTER_MANAGER_MAX_LENGTH,
	validateRequesterIdentityFields,
	type RequesterIdentityFields
} from './requester-identity-validation';

const validRequester: RequesterIdentityFields = {
	area: 'Operações',
	department: '',
	manager: 'Carlos Mendes',
	additionalContact: ''
};

function pickRequesterErrors(errors: Record<string, string>): Record<string, string> {
	return Object.fromEntries(Object.entries(errors).filter(([key]) => key.startsWith('requester.')));
}

function buildAdminDraft(requester: RequesterIdentityFields): EditableDraft {
	return {
		requester: {
			fullName: 'Solicitante Fictício',
			corporateEmail: 'solicitante@example.com',
			...requester
		},
		demand: {
			title: 'Título',
			requestType: 'Automação',
			category: 'Automação',
			processName: 'Processo',
			description: 'Descrição',
			problem: 'Problema',
			expectedResult: 'Resultado',
			justification: 'Justificativa'
		},
		operational: {
			processDescription: 'Descrição',
			processSteps: 'Etapas',
			systemsUsed: 'Sistema',
			executionFrequency: 'Mensal',
			volumetry: '100',
			peopleInvolved: '1',
			averageExecutionTime: '1 hora',
			monthlyEffortHours: '0',
			hasManualControls: false,
			mainRisks: 'Riscos',
			clientImpact: 'Impacto',
			operationalImpact: 'Baixo',
			desiredDeadline: '2999-12-31',
			perceivedCriticality: 'Baixa'
		},
		complementary: undefined
	} as unknown as EditableDraft;
}

function buildRequesterDraft(requester: RequesterIdentityFields): RequesterEditDraft {
	return {
		requester: {
			area: requester.area ?? '',
			department: requester.department ?? '',
			manager: requester.manager ?? '',
			additionalContact: requester.additionalContact ?? ''
		},
		demand: {
			title: 'Título',
			requestType: 'Automação',
			category: 'Automação',
			processName: 'Processo',
			description: 'Descrição',
			problem: 'Problema',
			expectedResult: 'Resultado',
			justification: 'Justificativa'
		},
		operational: {
			processDescription: 'Descrição',
			processSteps: 'Etapas',
			systemsUsed: 'Sistema',
			executionFrequency: 'Mensal',
			volumetry: '100',
			peopleInvolved: '1',
			averageExecutionTime: '1 hora',
			monthlyEffortHours: '0',
			hasManualControls: false,
			mainRisks: 'Riscos',
			clientImpact: 'Impacto',
			operationalImpact: 'Baixo',
			desiredDeadline: '2999-12-31',
			perceivedCriticality: 'Baixa'
		},
		complementary: {
			hasProcessDocumentation: false,
			hasSimilarSolution: false,
			dependsOnOtherAreas: false,
			handlesRestrictedInfo: false,
			additionalNotes: ''
		}
	} as unknown as RequesterEditDraft;
}

describe('validateRequesterIdentityFields', () => {
	it('aceita identificação válida', () => {
		expect(validateRequesterIdentityFields(validRequester)).toEqual({});
	});

	it('aceita contato adicional vazio', () => {
		expect(
			validateRequesterIdentityFields({ ...validRequester, additionalContact: '   ' })
		).toEqual({});
	});

	it('rejeita departamento com dígitos', () => {
		expect(
			validateRequesterIdentityFields({ ...validRequester, department: 'Operações1' })
		).toEqual({ 'requester.department': 'Apenas texto.' });
	});

	it('rejeita contato adicional com menos de 3 caracteres', () => {
		expect(validateRequesterIdentityFields({ ...validRequester, additionalContact: '1' })).toEqual({
			'requester.additionalContact': 'Informe um contato válido.'
		});
		expect(validateRequesterIdentityFields({ ...validRequester, additionalContact: 'Op' })).toEqual(
			{ 'requester.additionalContact': 'Informe um contato válido.' }
		);
	});

	it('rejeita área com dígitos', () => {
		expect(validateRequesterIdentityFields({ ...validRequester, area: 'Área1' })).toEqual({
			'requester.area': 'Campo obrigatório, apenas texto.'
		});
	});

	it('rejeita gestor com dígitos', () => {
		expect(validateRequesterIdentityFields({ ...validRequester, manager: 'Gestor1' })).toEqual({
			'requester.manager': 'Campo obrigatório, apenas texto.'
		});
	});

	it('rejeita área vazia', () => {
		expect(validateRequesterIdentityFields({ ...validRequester, area: '   ' })).toEqual({
			'requester.area': 'Campo obrigatório, apenas texto.'
		});
	});

	it('rejeita gestor vazio', () => {
		expect(validateRequesterIdentityFields({ ...validRequester, manager: '' })).toEqual({
			'requester.manager': 'Campo obrigatório, apenas texto.'
		});
	});

	it('aplica o limite máximo de caracteres por campo', () => {
		expect(
			validateRequesterIdentityFields({
				area: 'a'.repeat(REQUESTER_AREA_MAX_LENGTH + 1),
				department: 'a'.repeat(REQUESTER_DEPARTMENT_MAX_LENGTH + 1),
				manager: 'a'.repeat(REQUESTER_MANAGER_MAX_LENGTH + 1),
				additionalContact: '1'.repeat(REQUESTER_ADDITIONAL_CONTACT_MAX_LENGTH + 1)
			})
		).toEqual({
			'requester.area': `Máximo de ${REQUESTER_AREA_MAX_LENGTH} caracteres.`,
			'requester.department': `Máximo de ${REQUESTER_DEPARTMENT_MAX_LENGTH} caracteres.`,
			'requester.manager': `Máximo de ${REQUESTER_MANAGER_MAX_LENGTH} caracteres.`,
			'requester.additionalContact': `Máximo de ${REQUESTER_ADDITIONAL_CONTACT_MAX_LENGTH} caracteres.`
		});
	});
});

describe('paridade entre as visões ADM e solicitante', () => {
	it.each([
		['válido', validRequester],
		['departamento com dígitos', { ...validRequester, department: 'Operações1' }],
		['contato adicional "1"', { ...validRequester, additionalContact: '1' }],
		['contato adicional "Op"', { ...validRequester, additionalContact: 'Op' }],
		['área com dígitos', { ...validRequester, area: 'Área1' }],
		['gestor vazio', { ...validRequester, manager: '' }]
	] as const)('gera os mesmos erros de identificação: %s', (_label, requester) => {
		const adminErrors = pickRequesterErrors(validateEditDraft(buildAdminDraft(requester)));
		const requesterErrors = pickRequesterErrors(
			validateRequesterEditDraft(buildRequesterDraft(requester), '2999-12-31')
		);

		expect(requesterErrors).toEqual(adminErrors);
		expect(requesterErrors).toEqual(validateRequesterIdentityFields(requester));
	});
});
