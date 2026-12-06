import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '$lib/types/result';

const api = vi.hoisted(() => ({
	login: vi.fn(),
	logout: vi.fn(),
	getMe: vi.fn(),
	touchSession: vi.fn(),
	changePassword: vi.fn()
}));

vi.mock('$lib/api/auth.api', () => api);

import { getMe, touchSession } from '$lib/services/auth.service';
import {
	isSessionExpired,
	notifySessionExpired,
	resetSessionExpired
} from '$lib/utils/session-events';

const VALID_SESSION = {
	idleTimeoutSeconds: 1800,
	warningBeforeSeconds: 60,
	expiresAt: '2026-01-01T12:30:00.000Z',
	serverTime: '2026-01-01T12:00:00.000Z'
};

const RAW_USER = {
	id: 'usuario-ficticio',
	name: 'Pessoa Fictícia',
	email: 'pessoa@exemplo.invalid',
	profile: { name: 'Analista', isRoot: false },
	mustChangePassword: false,
	permissions: []
};

describe('touchSession', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		resetSessionExpired();
	});

	it('devolve o bloco atualizado e rearma o evento', async () => {
		notifySessionExpired();
		expect(isSessionExpired()).toBe(true);

		api.touchSession.mockResolvedValue({ session: VALID_SESSION });

		const result = await touchSession();

		expect(result).toEqual({ ok: true, data: VALID_SESSION });
		expect(isSessionExpired()).toBe(false);
	});

	it('propaga 401 session_expired', async () => {
		api.touchSession.mockRejectedValue(new ApiError(401, 'expirou', 'session_expired'));

		const result = await touchSession();

		expect(result).toEqual({
			ok: false,
			error: {
				status: 401,
				code: 'session_expired',
				message: 'Sua sessão expirou. Entre novamente para continuar.'
			}
		});
	});

	it('trata payload inválido como falha de renovação', async () => {
		api.touchSession.mockResolvedValue({});

		const result = await touchSession();

		expect(result).toEqual({
			ok: false,
			error: { message: 'Não foi possível renovar a sessão.' }
		});
	});

	it('trata falha de conexão', async () => {
		api.touchSession.mockRejectedValue(new TypeError('Failed to fetch'));

		const result = await touchSession();

		expect(result).toEqual({
			ok: false,
			error: { message: 'Não foi possível conectar ao servidor.' }
		});
	});
});

describe('getMe com sessão', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		resetSessionExpired();
	});

	it('inclui o bloco de sessão e rearma o evento', async () => {
		notifySessionExpired();
		api.getMe.mockResolvedValue({ ...RAW_USER, session: VALID_SESSION });

		const result = await getMe();

		expect(result.ok).toBe(true);
		if (result.ok) expect(result.data.session).toEqual(VALID_SESSION);
		expect(isSessionExpired()).toBe(false);
	});

	it('propaga o código do erro', async () => {
		api.getMe.mockRejectedValue(new ApiError(401, 'expirada', 'session_expired'));

		const result = await getMe();

		expect(result).toEqual({
			ok: false,
			error: {
				status: 401,
				code: 'session_expired',
				message: 'Sessão expirada ou inválida.'
			}
		});
	});
});
