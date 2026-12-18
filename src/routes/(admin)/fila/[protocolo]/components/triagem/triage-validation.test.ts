import { describe, expect, it } from 'vitest';
import { createEmptyTriageAssessment, type TriageAssessment } from '$lib/types/triage';
import type { PortalStatus } from '$lib/types/portal-config';
import {
	validateTriageDraft,
	validateTriageField,
	type TriageValidationContext
} from './triage-validation';

function status(overrides: Partial<PortalStatus>): PortalStatus {
	return {
		id: 9,
		name: 'Elegível',
		isCore: false,
		isPublic: false,
		isTerminal: false,
		triageMode: 'conclusion_only',
		mappingMode: 'conclusion_only',
		isRestricted: false,
		tone: 'success',
		isActive: true,
		isDuplicateCorpusEligible: true,
		isPaused: false,
		...overrides
	};
}

const ELIGIBLE = status({});
const BACKLOG = status({ id: 5, name: 'Backlog', tone: 'info' });
const context: TriageValidationContext = { statuses: [ELIGIBLE, BACKLOG] };

function draft(overrides: Partial<TriageAssessment>): TriageAssessment {
	return {
		...createEmptyTriageAssessment(),
		changeCategory: 'Não',
		result: 'Resultado de teste',
		conclusionJustification: 'Justificativa de teste',
		...overrides
	};
}

describe('validateTriageDraft — RF29 não aderente + Elegível', () => {
	it('recusa saída Elegível quando adherentToScope é Não', () => {
		const errors = validateTriageDraft(
			draft({
				adherentToScope: 'Não',
				adherentJustification: 'Fora do escopo do produto.',
				exitStatus: ELIGIBLE.id
			}),
			context
		);

		expect(errors['exitStatus']).toBe(
			'Solicitação não aderente ao escopo não pode ter saída Elegível.'
		);
	});

	it('aceita saída Elegível quando adherentToScope é Sim', () => {
		const errors = validateTriageDraft(
			draft({
				adherentToScope: 'Sim',
				preliminaryComplexity: 'Baixa',
				perceivedRisks: 'Baixo',
				exitStatus: ELIGIBLE.id
			}),
			context
		);

		expect(errors['exitStatus']).toBeUndefined();
	});

	it('aceita saída não Elegível quando adherentToScope é Não', () => {
		const errors = validateTriageDraft(
			draft({
				adherentToScope: 'Não',
				adherentJustification: 'Fora do escopo do produto.',
				exitStatus: BACKLOG.id
			}),
			context
		);

		expect(errors['exitStatus']).toBeUndefined();
	});
});

describe('validateTriageField — dependência adherentToScope ↔ exitStatus (RF29)', () => {
	it('validar adherentToScope revalida exitStatus', () => {
		const picked = validateTriageField(
			draft({
				adherentToScope: 'Não',
				adherentJustification: 'Fora do escopo do produto.',
				exitStatus: ELIGIBLE.id
			}),
			'adherentToScope',
			context
		);

		expect(picked['exitStatus']).toBe(
			'Solicitação não aderente ao escopo não pode ter saída Elegível.'
		);
	});

	it('validar exitStatus revalida a regra com adherentToScope Não', () => {
		const picked = validateTriageField(
			draft({
				adherentToScope: 'Não',
				adherentJustification: 'Fora do escopo do produto.',
				exitStatus: ELIGIBLE.id
			}),
			'exitStatus',
			context
		);

		expect(picked['exitStatus']).toBe(
			'Solicitação não aderente ao escopo não pode ter saída Elegível.'
		);
	});
});
