import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RequestDraftPayload } from '$lib/types/request';

const client = vi.hoisted(() => ({ apiClient: vi.fn() }));
vi.mock('./client', () => client);
vi.mock('$lib/mocks', () => ({ MOCK_DOMAINS: null }));

import { deleteRequestDraft, getRequestDraft, putRequestDraft } from './request-draft.api';

const draft: RequestDraftPayload = {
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
		title: '',
		category: '',
		processName: '',
		requestType: '',
		description: '',
		problem: '',
		justification: '',
		expectedResult: ''
	},
	operational: {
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
	},
	complementary: {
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
	},
	currentStep: 1,
	completedSteps: [],
	visitedSteps: [1]
};

describe('request-draft.api — transporte', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('lê o rascunho com GET /requests/draft', async () => {
		const fetchImpl = vi.fn();
		client.apiClient.mockResolvedValue({ draft: null, updatedAt: null });

		await getRequestDraft(fetchImpl);

		expect(client.apiClient).toHaveBeenCalledWith('/requests/draft', {}, fetchImpl);
	});

	it('grava o rascunho com PUT /requests/draft e corpo { draft }', async () => {
		const fetchImpl = vi.fn();
		client.apiClient.mockResolvedValue({ draft, updatedAt: '2026-12-15T12:00:00.000Z' });

		await putRequestDraft(draft, fetchImpl);

		expect(client.apiClient).toHaveBeenCalledWith(
			'/requests/draft',
			{ method: 'PUT', body: JSON.stringify({ draft }) },
			fetchImpl
		);
	});

	it('descarta o rascunho com DELETE /requests/draft', async () => {
		const fetchImpl = vi.fn();
		client.apiClient.mockResolvedValue(undefined);

		await deleteRequestDraft(fetchImpl);

		expect(client.apiClient).toHaveBeenCalledWith(
			'/requests/draft',
			{ method: 'DELETE' },
			fetchImpl
		);
	});
});
