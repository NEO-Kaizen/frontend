import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RequestDraftPayload } from '$lib/types/request';
import { ApiError } from '$lib/types/result';

const api = vi.hoisted(() => ({
	getRequestDraft: vi.fn(),
	putRequestDraft: vi.fn(),
	deleteRequestDraft: vi.fn()
}));
vi.mock('$lib/api/request-draft.api', () => api);

import { discardRequestDraft, loadRequestDraft, saveRequestDraft } from './request-draft.service';

function buildDraft(): RequestDraftPayload {
	return {
		version: 1,
		identification: {
			fullName: 'Maria Silva',
			corporateEmail: 'maria@empresa.com.br',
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
			files: [{ id: 'file-1', fileName: 'manual.pdf', mimeType: 'application/pdf', sizeBytes: 10 }],
			preferredSchedule: ['manha']
		},
		currentStep: 2,
		completedSteps: [1],
		visitedSteps: [1, 2]
	};
}

const updatedAt = '2026-12-15T12:00:00.000Z';

describe('request-draft.service — leitura', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('retorna o rascunho quando a resposta é válida', async () => {
		const draft = buildDraft();
		api.getRequestDraft.mockResolvedValue({ draft, updatedAt });

		await expect(loadRequestDraft()).resolves.toEqual({ ok: true, data: { draft, updatedAt } });
	});

	it('aceita resposta sem rascunho', async () => {
		api.getRequestDraft.mockResolvedValue({ draft: null, updatedAt: null });

		await expect(loadRequestDraft()).resolves.toEqual({
			ok: true,
			data: { draft: null, updatedAt: null }
		});
	});

	it('rejeita resposta com rascunho inválido', async () => {
		api.getRequestDraft.mockResolvedValue({ draft: { version: 2 }, updatedAt });

		await expect(loadRequestDraft()).resolves.toEqual({
			ok: false,
			error: { message: 'Não foi possível carregar o rascunho.' }
		});
	});

	it('converte ApiError em resultado de erro com status e código', async () => {
		api.getRequestDraft.mockRejectedValue(
			new ApiError(401, 'Sessão expirada.', 'core_unauthorized')
		);

		await expect(loadRequestDraft()).resolves.toEqual({
			ok: false,
			error: {
				status: 401,
				code: 'core_unauthorized',
				fields: undefined,
				message: 'Não foi possível carregar o rascunho.'
			}
		});
	});

	it('converte falha inesperada em resultado de erro', async () => {
		api.getRequestDraft.mockRejectedValue(new Error('boom'));

		await expect(loadRequestDraft()).resolves.toEqual({
			ok: false,
			error: { message: 'Não foi possível carregar o rascunho.' }
		});
	});
});

describe('request-draft.service — gravação', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('envia o rascunho e devolve a resposta validada', async () => {
		const draft = buildDraft();
		api.putRequestDraft.mockResolvedValue({ draft, updatedAt });

		await expect(saveRequestDraft(draft)).resolves.toEqual({
			ok: true,
			data: { draft, updatedAt }
		});
		expect(api.putRequestDraft).toHaveBeenCalledWith(draft);
	});

	it('rejeita resposta inválida do servidor', async () => {
		api.putRequestDraft.mockResolvedValue({ draft: { version: 1 }, updatedAt });

		await expect(saveRequestDraft(buildDraft())).resolves.toEqual({
			ok: false,
			error: { message: 'Não foi possível salvar o rascunho.' }
		});
	});

	it('converte falha de gravação em resultado de erro', async () => {
		api.putRequestDraft.mockRejectedValue(new ApiError(500, 'Falha.'));

		await expect(saveRequestDraft(buildDraft())).resolves.toEqual({
			ok: false,
			error: {
				status: 500,
				code: undefined,
				fields: undefined,
				message: 'Não foi possível salvar o rascunho.'
			}
		});
	});
});

describe('request-draft.service — descarte', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('descarta o rascunho no servidor', async () => {
		api.deleteRequestDraft.mockResolvedValue(undefined);

		await expect(discardRequestDraft()).resolves.toEqual({ ok: true, data: undefined });
		expect(api.deleteRequestDraft).toHaveBeenCalledTimes(1);
	});

	it('converte falha de descarte em resultado de erro', async () => {
		api.deleteRequestDraft.mockRejectedValue(new ApiError(404, 'Ausente.'));

		await expect(discardRequestDraft()).resolves.toEqual({
			ok: false,
			error: {
				status: 404,
				code: undefined,
				fields: undefined,
				message: 'Não foi possível descartar o rascunho.'
			}
		});
	});
});
