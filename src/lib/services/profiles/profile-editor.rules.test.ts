import { describe, expect, it } from 'vitest';
import { updateProfilePayload } from './profile-editor.rules';
describe('updateProfilePayload', () => {
	it('identity-only envia apenas name/description', () => {
		const p = updateProfilePayload({
			profile: {
				id: '1',
				name: 'X',
				description: null,
				isActive: true,
				isRoot: false,
				isAssignableTriage: false,
				isAssignableMapping: false,
				userCount: 0,
				permissions: []
			} as any,
			name: 'Y',
			description: '',
			permissions: [],
			compositionChanged: false,
			canEditComposition: false,
			isAssignableTriage: false,
			isAssignableMapping: false
		});
		expect(Object.keys(p)).toEqual(['name']);
	});

	it('scope identity ignora composicao mesmo quando alterada', () => {
		const p = updateProfilePayload({
			profile: {
				id: '1',
				name: 'X',
				description: null,
				isActive: true,
				isRoot: false,
				isAssignableTriage: false,
				isAssignableMapping: false,
				userCount: 0,
				permissions: []
			} as any,
			name: 'Y',
			description: 'desc',
			permissions: [{ key: 'request:read', custody: 'global' } as any],
			compositionChanged: true,
			canEditComposition: true,
			isAssignableTriage: true,
			isAssignableMapping: false,
			scope: 'identity'
		});
		expect(Object.keys(p)).toEqual(['name', 'description']);
	});
});
