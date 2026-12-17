import { describe, expect, it, vi } from 'vitest';
import type { MappingDraft } from '$lib/types/mapping';

// Evita importar o client HTTP (e o `$env/dynamic/public`) só para testar o payload.
vi.mock('$lib/api/mapping.api', () => ({ getMapping: vi.fn(), saveMapping: vi.fn() }));

import { buildMappingPayload } from './mapping.service';

describe('buildMappingPayload — RF29', () => {
	it('omite mappingAssigneeId mesmo quando o draft traz um designado', () => {
		const draft: MappingDraft = {
			scheduledFor: '2026-12-20T10:00',
			durationMinutes: '60',
			modality: 'REMOTE',
			meetingLink: 'https://example.invalid/reuniao',
			location: '',
			notes: '',
			participants: [],
			targetStatus: '6',
			justification: '',
			lastTechnicalMessage: '',
			mappingAssigneeId: 'analista-ficticio'
		};

		const payload = buildMappingPayload(draft);

		// A designação acontece só pela rota interna (gatilho único da RN09);
		// o PUT de mapeamento não deve enviar nem limpar o designado.
		expect(payload).not.toHaveProperty('mappingAssigneeId');
	});
});
