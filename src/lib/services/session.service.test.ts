import { describe, expect, it } from 'vitest';
import { UNNAMED_PROFILE_LABEL } from '$lib/utils/profile-labels';
import {
	sanitizeSessionInfo,
	sanitizeSessionPayload,
	sanitizeSessionUser
} from './session.service';

const VALID_SESSION = {
	idleTimeoutSeconds: 1800,
	warningBeforeSeconds: 60,
	expiresAt: '2026-01-01T12:30:00.000Z',
	serverTime: '2026-01-01T12:00:00.000Z'
};

function payload(overrides: Record<string, unknown> = {}) {
	return {
		id: ' usuario-ficticio-1 ',
		name: 'Ana Souza',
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
		expect(user?.name).toBe('Ana Souza');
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

	it('preserva chave fora do catálogo do frontend vinda do backend (#414)', () => {
		// Um backend mais novo pode conceder chave que este frontend ainda não
		// conhece; descartá-la do ator quebra a contenção de autoridade da UI.
		const user = sanitizeSessionUser(
			payload({ permissions: [{ key: 'request:future_pause', custody: 'assigned' }] })
		);

		expect(user?.permissions).toEqual([{ key: 'request:future_pause', custody: 'assigned' }]);
	});

	it('descarta chave conhecida com vínculo inválido e entradas malformadas', () => {
		const user = sanitizeSessionUser(
			payload({
				permissions: [
					{ key: 'request:sla_pause', custody: 'global' },
					{ key: 'request:read', custody: 'own' },
					{ key: 42, custody: 'all' },
					{ key: 'request:read', custody: 'bogus' },
					'nao-e-objeto'
				]
			})
		);

		expect(user?.permissions).toEqual([]);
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

describe('sanitizeSessionInfo', () => {
	it('aceita um bloco válido', () => {
		expect(sanitizeSessionInfo(VALID_SESSION)).toEqual(VALID_SESSION);
	});

	it('rejeita valores inválidos', () => {
		expect(sanitizeSessionInfo(null)).toBeNull();
		expect(sanitizeSessionInfo({ ...VALID_SESSION, idleTimeoutSeconds: 0 })).toBeNull();
		expect(sanitizeSessionInfo({ ...VALID_SESSION, idleTimeoutSeconds: 1800.5 })).toBeNull();
		expect(sanitizeSessionInfo({ ...VALID_SESSION, warningBeforeSeconds: -1 })).toBeNull();
		expect(sanitizeSessionInfo({ ...VALID_SESSION, warningBeforeSeconds: 1801 })).toBeNull();
		expect(sanitizeSessionInfo({ ...VALID_SESSION, expiresAt: 'ontem' })).toBeNull();
		expect(sanitizeSessionInfo({ ...VALID_SESSION, serverTime: 123 })).toBeNull();
	});

	it('rejeita datas sem timezone explícito', () => {
		expect(sanitizeSessionInfo({ ...VALID_SESSION, expiresAt: '2026-01-01' })).toBeNull();
		expect(sanitizeSessionInfo({ ...VALID_SESSION, serverTime: '2026-01-01T12:00:00' })).toBeNull();
		expect(
			sanitizeSessionInfo({ ...VALID_SESSION, expiresAt: '2026-01-01T12:30:00+03:00' })
		).toEqual({ ...VALID_SESSION, expiresAt: '2026-01-01T12:30:00+03:00' });
	});

	it('desembrulha o bloco em respostas de touch', () => {
		expect(sanitizeSessionPayload({ session: VALID_SESSION })).toEqual(VALID_SESSION);
		expect(sanitizeSessionPayload(VALID_SESSION)).toEqual(VALID_SESSION);
		expect(sanitizeSessionPayload({ session: null })).toBeNull();
		expect(sanitizeSessionPayload({})).toBeNull();
	});
});

describe('sanitizeSessionUser com sessão', () => {
	it('inclui o bloco válido', () => {
		expect(sanitizeSessionUser(payload({ session: VALID_SESSION }))?.session).toEqual(
			VALID_SESSION
		);
	});

	it('degrada sem o bloco ou com bloco inválido', () => {
		expect(sanitizeSessionUser(payload())?.session).toBeUndefined();
		expect(
			sanitizeSessionUser(payload({ session: { idleTimeoutSeconds: 'x' } }))?.session
		).toBeUndefined();
	});
});
