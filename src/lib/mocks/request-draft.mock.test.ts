import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '$lib/types/auth';
import type { RequestDraftPayload } from '$lib/types/request';

const session = vi.hoisted(() => ({ user: vi.fn() }));
vi.mock('./auth.mock', async (importOriginal) => ({
	...(await importOriginal<typeof import('./auth.mock')>()),
	getMockSessionUser: session.user
}));

import {
	deleteRequestDraftMock,
	getRequestDraftMock,
	putRequestDraftMock
} from './request-draft.mock';

const TTL_MS = 7 * 24 * 60 * 60 * 1000;

function buildUser(overrides: Partial<SessionUser> = {}): SessionUser {
	return {
		id: 'user-1',
		name: 'Maria Silva',
		email: 'maria@empresa.com.br',
		avatarUrl: null,
		profile: { id: '1', name: 'Solicitante', isRoot: false },
		isRoot: false,
		mustChangePassword: false,
		permissions: [],
		...overrides
	};
}

function buildDraft(): RequestDraftPayload {
	return {
		version: 1,
		identification: {
			fullName: 'Nome adulterado',
			corporateEmail: 'adulterado@externo.com',
			area: 'Operações',
			department: 'Atendimento',
			manager: 'João Souza',
			additionalContact: ''
		},
		demand: {
			title: 'Automatizar triagem',
			category: 'Automação',
			processName: 'Triagem de chamados',
			requestType: 'Melhoria',
			description: 'Descrição fictícia',
			problem: 'Processo manual',
			justification: 'Reduzir retrabalho',
			expectedResult: 'Triagem automática'
		},
		operational: {
			processDescription: 'Descrição do processo',
			processSteps: 'Passo 1',
			systemsUsed: 'Sistema interno',
			executionFrequency: 'Diária',
			volumetry: '100',
			peopleInvolved: '2',
			averageExecutionTime: '30min',
			monthlyEffortHours: '10',
			hasManualControls: 'Sim',
			hasManualControlsDetail: 'Planilha',
			mainRisks: 'Erro humano',
			clientImpact: 'Baixo',
			operationalImpact: 'Médio',
			desiredDeadline: '2026-01-31',
			perceivedCriticality: 'Média'
		},
		complementary: {
			hasProcessDocumentation: 'Sim',
			hasProcessDocumentationDetail: 'Manual',
			hasSimilarSolution: 'Não',
			hasSimilarSolutionDetail: '',
			dependsOnOtherAreas: 'Não',
			dependsOnOtherAreasDetail: '',
			handlesRestrictedInfo: 'Não',
			handlesRestrictedInfoDetail: '',
			additionalNotes: '',
			files: [],
			preferredSchedule: ['manha']
		},
		currentStep: 3,
		completedSteps: [1, 2],
		visitedSteps: [1, 2, 3]
	};
}

const baseNow = Date.parse('2026-12-15T12:00:00.000Z');

describe('request-draft.mock — sessão e identidade', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		session.user.mockReturnValue(null);
	});

	it('sem sessão não há rascunho e escrita/descarte falham com 401', () => {
		expect(getRequestDraftMock(baseNow)).toEqual({ draft: null, updatedAt: null });
		expect(() => putRequestDraftMock(buildDraft(), baseNow)).toThrow(
			expect.objectContaining({ status: 401 })
		);
		expect(() => deleteRequestDraftMock()).toThrow(expect.objectContaining({ status: 401 }));
	});

	it('reescreve a identidade a partir da conta da sessão', () => {
		const user = buildUser();
		session.user.mockReturnValue(user);

		const saved = putRequestDraftMock(buildDraft(), baseNow);
		expect(saved.draft?.identification).toMatchObject({
			fullName: user.name,
			corporateEmail: user.email,
			area: 'Operações'
		});
		expect(saved.updatedAt).toBe(new Date(baseNow).toISOString());
		expect(getRequestDraftMock(baseNow).draft).toEqual(saved.draft);
	});

	it('isola o rascunho por usuário', () => {
		session.user.mockReturnValue(buildUser({ id: 'user-1' }));
		putRequestDraftMock(buildDraft(), baseNow);

		session.user.mockReturnValue(buildUser({ id: 'user-2' }));
		expect(getRequestDraftMock(baseNow)).toEqual({ draft: null, updatedAt: null });
	});

	it('reescreve a identidade também na leitura quando a conta muda', () => {
		session.user.mockReturnValue(buildUser());
		putRequestDraftMock(buildDraft(), baseNow);

		session.user.mockReturnValue(
			buildUser({ name: 'Maria Atualizada', email: 'maria.atualizada@empresa.com.br' })
		);
		const loaded = getRequestDraftMock(baseNow);

		expect(loaded.draft?.identification).toMatchObject({
			fullName: 'Maria Atualizada',
			corporateEmail: 'maria.atualizada@empresa.com.br',
			area: 'Operações'
		});
	});
});

describe('request-draft.mock — retomada e TTL', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('descarta o rascunho quando o TTL de 7 dias expira', () => {
		session.user.mockReturnValue(buildUser({ id: 'user-ttl' }));
		putRequestDraftMock(buildDraft(), baseNow);

		expect(getRequestDraftMock(baseNow + TTL_MS - 1).draft).not.toBeNull();
		expect(getRequestDraftMock(baseNow + TTL_MS + 1)).toEqual({ draft: null, updatedAt: null });

		putRequestDraftMock(buildDraft(), baseNow + TTL_MS + 1);
		expect(getRequestDraftMock(baseNow + TTL_MS + 1).draft).not.toBeNull();
	});

	it('remove o rascunho ao descartar', () => {
		session.user.mockReturnValue(buildUser({ id: 'user-delete' }));
		putRequestDraftMock(buildDraft(), baseNow);

		deleteRequestDraftMock();
		expect(getRequestDraftMock(baseNow)).toEqual({ draft: null, updatedAt: null });
	});

	it('devolve cópias defensivas do rascunho', () => {
		session.user.mockReturnValue(buildUser({ id: 'user-copy' }));
		const saved = putRequestDraftMock(buildDraft(), baseNow);
		const loaded = getRequestDraftMock(baseNow);

		if (!saved.draft || !loaded.draft) throw new Error('Esperava rascunho.');
		loaded.draft.demand.title = 'Alterado fora do store';
		expect(getRequestDraftMock(baseNow).draft?.demand.title).toBe('Automatizar triagem');
	});
});
