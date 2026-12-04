import { describe, expect, it } from 'vitest';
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

function rawUser(session?: unknown) {
	return {
		id: 'usuario-ficticio',
		name: 'Pessoa Fictícia',
		email: 'pessoa@exemplo.invalid',
		profile: { name: 'Analista', isRoot: false },
		mustChangePassword: false,
		permissions: [],
		...(session === undefined ? {} : { session })
	};
}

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

	it('desembrulha o bloco em respostas de touch', () => {
		expect(sanitizeSessionPayload({ session: VALID_SESSION })).toEqual(VALID_SESSION);
		expect(sanitizeSessionPayload(VALID_SESSION)).toEqual(VALID_SESSION);
		expect(sanitizeSessionPayload({ session: null })).toBeNull();
		expect(sanitizeSessionPayload({})).toBeNull();
	});
});

describe('sanitizeSessionUser com sessão', () => {
	it('inclui o bloco válido', () => {
		expect(sanitizeSessionUser(rawUser(VALID_SESSION))?.session).toEqual(VALID_SESSION);
	});

	it('degrada sem o bloco ou com bloco inválido', () => {
		expect(sanitizeSessionUser(rawUser())?.session).toBeUndefined();
		expect(sanitizeSessionUser(rawUser({ idleTimeoutSeconds: 'x' }))?.session).toBeUndefined();
	});
});
