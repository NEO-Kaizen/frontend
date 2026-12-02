import { describe, expect, it } from 'vitest';
import { UNNAMED_PROFILE_LABEL } from '$lib/utils/profile-labels';
import { sanitizeSessionUser } from './session.service';

function payload(overrides: Record<string, unknown> = {}) {
	return {
		id: ' usuario-ficticio-1 ',
		name: 'Pessoa Fictícia',
		email: 'pessoa@exemplo.invalid',
		avatarUrl: null,
		profile: { id: ' 3 ', name: ' Visualizador ', isRoot: false },
		permissions: [],
		...overrides
	};
}

describe('sanitizeSessionUser — contrato de sessão', () => {
	it('rejeita payload sem id e e-mail', () => {
		expect(sanitizeSessionUser(null)).toBeNull();
		expect(sanitizeSessionUser({ id: '1' })).toBeNull();
	});

	it('aceita o role legado como fallback de nome quando não há profile', () => {
		const user = sanitizeSessionUser(payload({ profile: undefined, role: ' Analista ' }));

		expect(user?.profile).toMatchObject({ id: '', name: 'Analista', isRoot: false });
		expect(user?.isRoot).toBe(false);
	});

	it('normaliza os espaços de id e nome do Perfil', () => {
		const user = sanitizeSessionUser(payload());

		expect(user?.id).toBe('usuario-ficticio-1');
		expect(user?.profile.id).toBe('3');
		expect(user?.profile.name).toBe('Visualizador');
	});

	it('trata Perfil sem isRoot como não Root', () => {
		const user = sanitizeSessionUser(payload({ profile: { id: '3', name: 'Visualizador' } }));

		expect(user?.profile.isRoot).toBe(false);
		expect(user?.isRoot).toBe(false);
	});

	it('usa o role legado ou rótulo neutro quando profile.name está vazio', () => {
		const comRole = sanitizeSessionUser(
			payload({ profile: { id: '3', name: '   ' }, role: ' Analista ' })
		);
		const semRole = sanitizeSessionUser(payload({ profile: { id: '3', name: '   ' } }));

		expect(comRole?.profile.name).toBe('Analista');
		expect(semRole?.profile.name).toBe(UNNAMED_PROFILE_LABEL);
	});

	it('ignora isRoot no topo: profile.isRoot é a única fonte de autoridade', () => {
		const falsoNoProfile = sanitizeSessionUser(
			payload({
				isRoot: true,
				profile: { id: '3', name: 'Visualizador', isRoot: false }
			})
		);
		const verdadeiroNoProfile = sanitizeSessionUser(
			payload({
				isRoot: false,
				profile: { id: '5', name: 'Admin Root', isRoot: true }
			})
		);

		expect(falsoNoProfile?.profile.isRoot).toBe(false);
		expect(falsoNoProfile?.isRoot).toBe(false);
		expect(verdadeiroNoProfile?.profile.isRoot).toBe(true);
		expect(verdadeiroNoProfile?.isRoot).toBe(true);
	});
});
