import { beforeAll, describe, expect, it } from 'vitest';
import { loginMock } from './auth.mock';
import { savePrioritizationMock } from './prioritization.mock';
import { assignAnalystMock, createTriageMock, getInternalRequestMock } from './requests.mock';
import type { CreateTriagePayload } from '$lib/types/triage';

function triagePayload(): CreateTriagePayload {
	return {
		adherentToScope: 'Sim',
		adherentJustification: '',
		changeCategory: 'Não',
		newCategory: '',
		preliminaryComplexity: 'Média',
		perceivedRisks: 'Baixo',
		suggestedResponsible: '',
		suggestedResponsibleJustification: '',
		exitStatus: 9,
		result: 'Elegível para avaliação',
		conclusionJustification: 'Justificativa fictícia de teste.'
	};
}

describe('requests.mock — RF29', () => {
	beforeAll(async () => {
		await loginMock({ email: 'admin@maat.com.br', password: 'admin' });
	});

	it('createTriageMock: 409 quando não há priorização salva na sessão', async () => {
		await expect(createTriageMock('MAAT-7C4F-1NXR', triagePayload())).rejects.toMatchObject({
			status: 409,
			code: 'request_triage_conflict',
			message: 'Conclua a priorização antes de finalizar a triagem.'
		});
	});

	it('createTriageMock: priorização salva na sessão resolve o 409 (score da fixture é null)', async () => {
		await savePrioritizationMock('MAAT-8K3P-9X2M', { impacto_operacional: 4 });

		const triage = await createTriageMock('MAAT-8K3P-9X2M', triagePayload());

		expect(triage.exitStatus).toBe(9);
	});

	it('createTriageMock aceita a saída numérica 19 e move o status interno para Duplicada', async () => {
		await savePrioritizationMock('MAAT-8K3P-9X2M', { impacto_operacional: 4 });

		const triage = await createTriageMock('MAAT-8K3P-9X2M', {
			...triagePayload(),
			exitStatus: 19,
			result: 'Demanda já atendida em outra solicitação.'
		});

		expect(triage.exitStatus).toBe(19);
		expect(triage.lastTechnicalMessage).toBeUndefined();
		const internal = await getInternalRequestMock('MAAT-8K3P-9X2M');
		expect(internal.status).toBe('Duplicada');
		expect(internal.triage?.exitStatus).toBe(19);
	});

	it('RN09: fixture interna MAAT-6H3P-8VXM está Elegível e designar mapeamento avança o status', async () => {
		// Analista atribuível do users.mock (perfil Analista, ativo).
		const updated = await assignAnalystMock('MAAT-6H3P-8VXM', '13', 'mapeamento');

		expect(updated.status).toBe('Aguardando mapeamento');
	});
});
