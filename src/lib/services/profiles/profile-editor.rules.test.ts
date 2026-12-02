import { describe, expect, it } from 'vitest';
import type { Profile } from '$lib/types/profile';
import { ROOT_PROFILE_LABEL } from '$lib/utils/profile-labels';
import { updateProfilePayload } from './profile-editor.rules';

function profileWithName(name: string, isRoot = false): Profile {
	return {
		id: 'profile-1',
		name,
		description: null,
		isActive: true,
		isRoot,
		isAssignableTriage: false,
		isAssignableMapping: false,
		userCount: 0,
		permissions: []
	};
}

function unchangedForm(name: string, profile: Profile | null) {
	return {
		profile,
		name,
		description: '',
		permissions: [],
		compositionChanged: false,
		canEditComposition: false,
		isAssignableTriage: false,
		isAssignableMapping: false
	};
}

describe('updateProfilePayload — comparação pelo nome exibido', () => {
	it('não gera PATCH de nome ao salvar um perfil Root com nome legado', () => {
		const payload = updateProfilePayload(
			unchangedForm(ROOT_PROFILE_LABEL, profileWithName('Admin Root', true))
		);

		expect(payload.name).toBeUndefined();
	});

	it('não gera PATCH de nome para um perfil sem nome', () => {
		const payload = updateProfilePayload(unchangedForm('Perfil sem nome', profileWithName('  ')));

		expect(payload.name).toBeUndefined();
	});

	it('gera PATCH quando o nome exibido realmente muda', () => {
		const payload = updateProfilePayload(
			unchangedForm('Analista Sênior', profileWithName('Analista'))
		);

		expect(payload.name).toBe('Analista Sênior');
	});
});
