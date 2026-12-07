import { describe, expect, it } from 'vitest';
import { profileDisplayName, ROOT_PROFILE_LABEL } from './profile-labels';

describe('profileDisplayName', () => {
	it('normaliza o nome legado do perfil de sistema', () => {
		expect(profileDisplayName({ name: 'Admin Root', isRoot: true })).toBe(ROOT_PROFILE_LABEL);
	});

	it('preserva um nome personalizado do perfil de sistema', () => {
		expect(profileDisplayName({ name: 'Chefe', isRoot: true })).toBe('Chefe');
	});

	it('usa um rótulo padrão quando o nome está vazio', () => {
		expect(profileDisplayName({ name: '  ', isRoot: false })).toBe('Perfil sem nome');
	});
});
