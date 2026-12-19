import { describe, expect, it } from 'vitest';
import { createEmptyTriageAssessment, type TriageAssessment } from '$lib/types/triage';
import type { PortalStatus } from '$lib/types/portal-config';
import {
	toTriagePayload,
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
const DUPLICATE = status({
	id: 19,
	name: 'Duplicada',
	tone: 'neutral',
	isTerminal: true,
	mappingMode: 'none'
});
const context: TriageValidationContext = { statuses: [ELIGIBLE, BACKLOG] };
const duplicateContext: TriageValidationContext = {
	statuses: [ELIGIBLE, BACKLOG, DUPLICATE]
};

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

describe('Triagem com Duplicada (19) — #418', () => {
	it('aceita o 19 ativo como saída de Triagem sem exigir retorno ao solicitante', () => {
		const errors = validateTriageDraft(
			draft({
				adherentToScope: 'Sim',
				preliminaryComplexity: 'Baixa',
				perceivedRisks: 'Baixo',
				exitStatus: 19
			}),
			duplicateContext
		);

		expect(errors['exitStatus']).toBeUndefined();
		expect(errors['lastTechnicalMessage']).toBeUndefined();
	});

	it('envia o 19 numérico e omite retorno ao solicitante de status interno', () => {
		const payload = toTriagePayload(
			draft({
				adherentToScope: 'Sim',
				preliminaryComplexity: 'Baixa',
				perceivedRisks: 'Baixo',
				exitStatus: 19,
				lastTechnicalMessage: 'Texto que não deve vazar para status interno.'
			}),
			duplicateContext.statuses
		);

		expect(payload.exitStatus).toBe(19);
		expect(payload).not.toHaveProperty('lastTechnicalMessage');
	});

	it('recusa o 19 inativo ou restrito como saída de Triagem', () => {
		const base = draft({
			adherentToScope: 'Sim',
			preliminaryComplexity: 'Baixa',
			perceivedRisks: 'Baixo',
			exitStatus: 19
		});
		const inactive = validateTriageDraft(base, {
			statuses: [ELIGIBLE, BACKLOG, { ...DUPLICATE, isActive: false }]
		});
		const restricted = validateTriageDraft(base, {
			statuses: [ELIGIBLE, BACKLOG, { ...DUPLICATE, isRestricted: true }]
		});
		const free = validateTriageDraft(base, {
			statuses: [ELIGIBLE, BACKLOG, { ...DUPLICATE, triageMode: 'free' }]
		});

		expect(inactive['exitStatus']).toBeDefined();
		expect(restricted['exitStatus']).toBeDefined();
		expect(free['exitStatus']).toBeDefined();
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
