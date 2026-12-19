import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/environment', () => ({ browser: true }));

import { createEmptyTriageAssessment } from '$lib/types/triage';
import {
	clearDraftFromSession,
	loadDraftFromSession,
	saveDraftToSession
} from './triage-draft.service';

describe('triage-draft.service — saída numérica 19 (#418)', () => {
	beforeEach(() => {
		sessionStorage.clear();
	});

	it('salva e retoma rascunho de Triagem com exitStatus 19', () => {
		const protocol = 'MAAT-8K3P-9X2M';
		const draft = { ...createEmptyTriageAssessment(), exitStatus: 19 };

		saveDraftToSession(protocol, draft);
		const restored = loadDraftFromSession(protocol);

		expect(restored?.exitStatus).toBe(19);
		clearDraftFromSession(protocol);
		expect(loadDraftFromSession(protocol)).toBeNull();
	});
});
