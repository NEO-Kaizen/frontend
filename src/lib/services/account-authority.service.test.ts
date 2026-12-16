import { describe, expect, it } from 'vitest';
import type { Profile } from '$lib/types/profile';
import { canManageUserWithProfile, listAdministrableProfiles } from './account-authority.service';
import { sanitizeSessionUser } from './session.service';

function profile(overrides: Partial<Profile> = {}): Profile {
	return {
		id: '2',
		name: 'Analista',
		description: null,
		isActive: true,
		isRoot: false,
		isAssignableTriage: true,
		isAssignableMapping: true,
		userCount: 1,
		permissions: [
			{ key: 'request:read', custody: 'assigned' },
			{ key: 'request:sla_pause', custody: 'assigned' },
			{ key: 'queue:read', custody: 'assigned' }
		],
		...overrides
	};
}

// Regressão #414: o catálogo do backend inclui `request:sla_pause`, mas a
// chave faltava em PERMISSION_KEYS do frontend. O sanitizador de sessão
// descartava a concessão do Administrador (`all`) e a contenção de autoridade
// falhava contra o perfil Analista (`assigned`, vindo cru de GET /profiles),
// desabilitando a edição de analistas em /usuarios.
describe('autoridade de conta — Administrador sobre Analista (#414)', () => {
	it('considera o Analista administrável pelo Administrador (base)', () => {
		const admin = sanitizeSessionUser({
			id: '10',
			name: 'Admin',
			email: 'admin@exemplo.invalid',
			profile: { id: '3', name: 'Administrador', isRoot: false },
			permissions: [
				{ key: 'request:read', custody: 'all' },
				{ key: 'request:sla_pause', custody: 'all' },
				{ key: 'queue:read', custody: 'all' },
				{ key: 'user:manage', custody: 'global' }
			]
		});

		expect(admin?.permissions).toContainEqual({ key: 'request:sla_pause', custody: 'all' });
		expect(canManageUserWithProfile(admin, profile())).toBe(true);
		expect(listAdministrableProfiles(admin, [profile()]).map((entry) => entry.id)).toEqual(['2']);
	});
});
