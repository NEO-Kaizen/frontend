import { beforeEach, describe, expect, it } from 'vitest';
import type { CreateTriagePayload } from '$lib/types/triage';
import type { RequestStatus } from '$lib/types/request';
import { loginMock } from './auth.mock';
import { savePrioritizationMock } from './prioritization.mock';
import { fetchPortalConfigMock, updateStatusesMock } from './portal-config.mock';
import { getSessionTrackingMock } from './requester-tracking.mock';
import {
	createTriageMock,
	getInternalRequestMock,
	getMockPublicStatus,
	mockInternalRequestDetails,
	mockRequestDetails,
	mockRequests,
	updateRequestStatusMock
} from './requests.mock';

const PROTOCOL = 'MAAT-8K3P-9X2M';
const summaries = structuredClone(mockRequests);
const publicDetails = structuredClone(mockRequestDetails);
const internalDetails = structuredClone(mockInternalRequestDetails);

function payload(overrides: Partial<CreateTriagePayload> = {}): CreateTriagePayload {
	return {
		adherentToScope: 'Sim',
		adherentJustification: '',
		changeCategory: 'Não',
		newCategory: '',
		preliminaryComplexity: 'Média',
		perceivedRisks: 'Baixo',
		suggestedResponsible: '',
		suggestedResponsibleJustification: '',
		exitStatus: 19,
		result: 'Demanda já existente em outra solicitação.',
		conclusionJustification: 'Justificativa interna sigilosa da triagem.',
		...overrides
	};
}

function setStatusAll(status: RequestStatus): void {
	for (const item of mockRequests) if (item.protocol === PROTOCOL) item.status = status;
	for (const item of mockRequestDetails) if (item.protocol === PROTOCOL) item.status = status;
	for (const item of mockInternalRequestDetails)
		if (item.protocol === PROTOCOL) item.status = status;
}

async function tracking() {
	const result = await getSessionTrackingMock(PROTOCOL);
	if (result.mode !== 'authenticated') throw new Error('Esperava tracking autenticado.');
	return result.details;
}

describe('#418 — projeção do mock ao concluir Triagem com Duplicada (19)', () => {
	beforeEach(async () => {
		mockRequests.splice(0, mockRequests.length, ...structuredClone(summaries));
		mockRequestDetails.splice(0, mockRequestDetails.length, ...structuredClone(publicDetails));
		mockInternalRequestDetails.splice(
			0,
			mockInternalRequestDetails.length,
			...structuredClone(internalDetails)
		);
		sessionStorage.clear();
		setStatusAll('Em triagem');
		const internal = mockInternalRequestDetails.find((item) => item.protocol === PROTOCOL);
		if (!internal) throw new Error('Fixture interna ausente.');
		internal.prioritization = {
			...internal.prioritization,
			score: 30,
			label: 'Alta'
		};
		await loginMock({ email: 'admin@maat.com.br', password: 'admin' });
		await savePrioritizationMock(PROTOCOL, { impacto_operacional: 4 });
	});

	it('preserva o último status público e não expõe a justificativa interna', async () => {
		const triage = await createTriageMock(PROTOCOL, payload());

		expect(triage.exitStatus).toBe(19);
		const internal = await getInternalRequestMock(PROTOCOL);
		expect(internal.status).toBe('Duplicada');

		const details = await tracking();
		expect(details.status).toBe('Em triagem');
		expect(JSON.stringify(details)).not.toContain('Justificativa interna sigilosa da triagem.');
	});

	it('não expõe um status interno quando a projeção pública não tem status público direto', () => {
		expect(getMockPublicStatus('MAAT-1Q9Z-5RKC')).toBe('Em mapeamento');
	});

	it('reconhece o 19 como terminal e bloqueia troca de status sem override', async () => {
		await createTriageMock(PROTOCOL, payload());
		const internal = mockInternalRequestDetails.find((item) => item.protocol === PROTOCOL);
		if (!internal) throw new Error('Fixture interna ausente.');
		internal.assignee = { id: '1', name: 'Ana Souza', email: 'analista@maat.com.br' };
		await loginMock({ email: 'analista@maat.com.br', password: 'admin' });

		await expect(
			updateRequestStatusMock(PROTOCOL, {
				targetStatus: 3,
				justification: 'Tentativa de alterar status terminal.',
				lastTechnicalMessage: 'Mensagem fictícia de retorno.'
			})
		).rejects.toMatchObject({
			status: 403,
			message: 'Não é possível alterar o status de uma solicitação finalizada.'
		});
	});

	it('exibe o nome vigente do catálogo no detalhe interno sem alterar o status público', async () => {
		const originalStatuses = (await fetchPortalConfigMock()).statuses;

		try {
			await updateStatusesMock({
				statuses: originalStatuses.map((status) =>
					status.id === 19 ? { ...status, name: 'Demanda repetida' } : status
				)
			});
			await createTriageMock(PROTOCOL, payload());

			const internal = await getInternalRequestMock(PROTOCOL);
			expect(internal.status).toBe('Demanda repetida');
			expect((await tracking()).status).toBe('Em triagem');
		} finally {
			await updateStatusesMock({ statuses: originalStatuses });
		}
	});
});
