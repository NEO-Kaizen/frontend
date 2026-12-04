import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '$lib/types/auth';

const session = vi.hoisted(() => ({ user: vi.fn() }));
vi.mock('./auth.mock', async (importOriginal) => ({
	...(await importOriginal<typeof import('./auth.mock')>()),
	getMockSessionUser: session.user
}));

import { getSessionTrackingMock, reopenRequestMock } from './requester-tracking.mock';
import { mockInternalRequestDetails, mockRequestDetails, mockRequests } from './requests.mock';

const owner: SessionUser = {
	id: '4',
	name: 'Carlos Mendes',
	email: 'solicitante@maat.com.br',
	avatarUrl: null,
	role: 'Solicitante',
	isRoot: false,
	mustChangePassword: false,
	permissions: [{ key: 'request:track', custody: 'own' }]
};
const protocol = 'MAAT-RF27-TEST';
const completed = 'MAAT-RF2A-AAA2';
const initialRequests = structuredClone(mockRequests);
const initialPublicDetails = structuredClone(mockRequestDetails);
const initialInternalDetails = structuredClone(mockInternalRequestDetails);

function addOwnedRequest(): void {
	const summary = mockRequests.find((item) => item.protocol === 'MAAT-6N2W-8VBM');
	const publicDetails = mockRequestDetails.find((item) => item.protocol === 'MAAT-6N2W-8VBM');
	const internalDetails = mockInternalRequestDetails.find(
		(item) => item.protocol === 'MAAT-6N2W-8VBM'
	);
	if (!summary || !publicDetails || !internalDetails) {
		throw new Error('Fixture de origem da solicitação não encontrado.');
	}

	mockRequests.push({
		...structuredClone(summary),
		protocol,
		status: 'Solicitação enviada',
		requesterUserId: owner.id,
		requesterName: owner.name,
		corporateEmail: owner.email
	});
	mockRequestDetails.push({
		...structuredClone(publicDetails),
		protocol,
		status: 'Solicitação enviada',
		demandTitle: 'Solicitação RF27 de teste'
	});
	mockInternalRequestDetails.push({
		...structuredClone(internalDetails),
		protocol,
		status: 'Solicitação enviada',
		triage: null,
		demand: { ...internalDetails.demand, title: 'Solicitação RF27 de teste' },
		requester: {
			...internalDetails.requester,
			fullName: owner.name,
			corporateEmail: owner.email
		}
	});
}

async function tracking(requestProtocol: string) {
	const result = await getSessionTrackingMock(requestProtocol);
	if (result.mode !== 'authenticated') throw new Error('Esperava tracking autenticado.');
	return result.details;
}

describe('canEdit do acompanhamento nos mocks', () => {
	beforeEach(() => {
		mockRequests.splice(0, mockRequests.length, ...structuredClone(initialRequests));
		mockRequestDetails.splice(
			0,
			mockRequestDetails.length,
			...structuredClone(initialPublicDetails)
		);
		mockInternalRequestDetails.splice(
			0,
			mockInternalRequestDetails.length,
			...structuredClone(initialInternalDetails)
		);
		sessionStorage.clear();
		session.user.mockReturnValue(owner);
	});

	it('permite editar somente quando o usuário vinculado é o titular', async () => {
		addOwnedRequest();

		expect((await tracking(protocol)).canEdit).toBe(true);

		session.user.mockReturnValue({ ...owner, id: '5' });
		expect((await tracking(protocol)).canEdit).toBe(false);
	});

	it('não permite editar uma solicitação enviada sem vínculo com a conta', async () => {
		addOwnedRequest();
		const summary = mockRequests.find((item) => item.protocol === protocol);
		if (!summary) throw new Error('Fixture RF27 ausente.');
		delete summary.requesterUserId;

		expect((await tracking(protocol)).canEdit).toBe(false);
	});

	it('mantém a edição bloqueada após reabrir uma solicitação com triagem histórica', async () => {
		const before = await tracking(completed);
		expect(before.canEdit).toBe(false);
		if (!before.closureRef) throw new Error('Esperava referência de encerramento.');

		await reopenRequestMock(completed, {
			justification: 'Reavaliar a solicitação',
			closureRef: before.closureRef
		});

		expect(await tracking(completed)).toMatchObject({
			status: 'Solicitação enviada',
			canEdit: false
		});
	});
});
