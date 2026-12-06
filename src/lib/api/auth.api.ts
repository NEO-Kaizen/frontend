import { apiClient } from './client';
import { MOCK_DOMAINS } from '$lib/mocks';
import type { ChangePasswordPayload, LoginCredentials } from '$lib/types/auth';

const AUTH_PATH = '/auth/login';
const LOGOUT_PATH = '/auth/logout';
const ME_PATH = '/auth/me';
const CHANGE_PASSWORD_PATH = '/auth/change-password';
const SESSION_TOUCH_PATH = '/auth/session/touch';

export async function login(credentials: LoginCredentials): Promise<unknown> {
	// DEV inline no ponto de chamada garante a eliminação do mock no build (DCE).
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.auth) {
		const { loginMock } = await import('$lib/mocks/auth.mock');
		return loginMock(credentials);
	}

	return apiClient<unknown>(AUTH_PATH, {
		method: 'POST',
		body: JSON.stringify(credentials)
	});
}

export async function logout(): Promise<unknown> {
	// DEV inline no ponto de chamada garante a eliminação do mock no build (DCE).
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.auth) {
		const { logoutMock } = await import('$lib/mocks/auth.mock');
		return logoutMock();
	}

	return apiClient<unknown>(LOGOUT_PATH, { method: 'POST' });
}

// `fetchImpl` confirma a sessão no servidor via /auth/me; `sessionId` só é lido
// pelo mock, para resolver a sessão de dev fora do browser. Com backend real o
// cookie é HttpOnly e a validação ocorre exclusivamente em /auth/me.
export async function getMe(fetchImpl?: typeof fetch, sessionId?: string): Promise<unknown> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.auth) {
		const { getMeResponseMock } = await import('$lib/mocks/auth.mock');
		return getMeResponseMock(sessionId);
	}

	return apiClient<unknown>(ME_PATH, {}, fetchImpl);
}

export async function touchSession(fetchImpl?: typeof fetch): Promise<unknown> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.auth) {
		const { touchSessionMock } = await import('$lib/mocks/auth.mock');
		return touchSessionMock();
	}

	return apiClient<unknown>(SESSION_TOUCH_PATH, { method: 'POST' }, fetchImpl);
}

export async function changePassword(payload: ChangePasswordPayload): Promise<void> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.auth) {
		const { changePasswordMock } = await import('$lib/mocks/auth.mock');
		return changePasswordMock(payload);
	}

	await apiClient<void>(CHANGE_PASSWORD_PATH, {
		method: 'PUT',
		body: JSON.stringify(payload)
	});
}
