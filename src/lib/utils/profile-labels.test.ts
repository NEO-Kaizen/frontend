import { describe, expect, it } from 'vitest';
import { isAdministratorProfile, profileDisplayName, ROOT_PROFILE_LABEL } from './profile-labels';

describe('isAdministratorProfile', () => {
	it('identifica somente o perfil base Administrador pelo ID configurado', () => {
		expect(isAdministratorProfile({ id: '3', name: 'Administrador' })).toBe(true);
		expect(isAdministratorProfile({ id: '4', name: 'Visualizador' })).toBe(false);
		expect(isAdministratorProfile({ id: '4', name: 'Administrador' })).toBe(false);
		expect(isAdministratorProfile({ id: 'custom', name: 'Administrador' })).toBe(false);
		expect(isAdministratorProfile({ id: '5', name: 'Admin Root' })).toBe(false);
		expect(isAdministratorProfile(null)).toBe(false);
	});
});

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
