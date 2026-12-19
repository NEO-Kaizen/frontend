import { describe, expect, it } from 'vitest';
import { DEFAULT_STATUSES } from '$lib/config/portal-defaults';
import { mappingConclusionOptions } from '$lib/utils/status';
import { emptyMappingDraft, validateMappingDraft } from './mapping-validation';

describe('Mapeamento não oferece Duplicada (19) — #418', () => {
	it('não lista o 19 entre as opções de conclusão do Mapeamento', () => {
		expect(mappingConclusionOptions(DEFAULT_STATUSES).some((option) => option.value === '19')).toBe(
			false
		);
	});

	it('recusa o 19 como status de destino na validação', () => {
		const errors = validateMappingDraft(
			{ ...emptyMappingDraft(), targetStatus: '19', justification: 'Tentativa de conclusão.' },
			'2026-12-18T12:00',
			DEFAULT_STATUSES
		);

		expect(errors['targetStatus']).toBeDefined();
	});
});
