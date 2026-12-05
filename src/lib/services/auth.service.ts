import {
	login as loginRequest,
	logout as logoutRequest,
	getMe as getMeRequest,
	touchSession as touchSessionRequest,
	changePassword as changePasswordRequest
} from '$lib/api/auth.api';
import type {
	ChangePasswordPayload,
	LoginCredentials,
	LoginResponse,
	SessionInfo,
	SessionUser
} from '$lib/types/auth';
import { ApiError, type Result } from '$lib/types/result';
import { resetSessionExpired } from '$lib/utils/session-events';
import { sanitizeSessionPayload, sanitizeSessionUser } from './session.service';

export async function login(credentials: LoginCredentials): Promise<Result<LoginResponse>> {
	try {
		const data = sanitizeSessionUser(await loginRequest(credentials));
		if (!data) {
			return { ok: false, error: { status: 401, message: 'Credenciais inválidas.' } };
		}
		resetSessionExpired();
		return { ok: true, data };
	} catch (error) {
		if (error instanceof ApiError) {
			return { ok: false, error: { status: error.status, message: 'Credenciais inválidas.' } };
		}
		return { ok: false, error: { message: 'Não foi possível conectar ao servidor.' } };
	}
}

export async function logout(): Promise<void> {
	try {
		await logoutRequest();
	} catch {
		// Falha na invalidação remota não deve bloquear o logout local.
	}
}

export async function getMe(
	fetchImpl?: typeof fetch,
	sessionId?: string
): Promise<Result<SessionUser>> {
	try {
		const data = sanitizeSessionUser(await getMeRequest(fetchImpl, sessionId));
		if (!data) {
			return {
				ok: false,
				error: { status: 401, message: 'Sessão expirada ou inválida.' }
			};
		}
		resetSessionExpired();
		return { ok: true, data };
	} catch (error) {
		if (error instanceof ApiError) {
			return {
				ok: false,
				error: {
					status: error.status,
					code: error.code,
					message: 'Sessão expirada ou inválida.'
				}
			};
		}
		return { ok: false, error: { message: 'Não foi possível validar a sessão.' } };
	}
}

export async function touchSession(fetchImpl?: typeof fetch): Promise<Result<SessionInfo>> {
	try {
		const session = sanitizeSessionPayload(await touchSessionRequest(fetchImpl));

		if (!session) {
			return { ok: false, error: { message: 'Não foi possível renovar a sessão.' } };
		}

		resetSessionExpired();
		return { ok: true, data: session };
	} catch (error) {
		if (error instanceof ApiError) {
			return {
				ok: false,
				error: {
					status: error.status,
					code: error.code,
					message:
						error.status === 401 && error.code === 'session_expired'
							? 'Sua sessão expirou. Entre novamente para continuar.'
							: 'Não foi possível renovar a sessão.'
				}
			};
		}

		return { ok: false, error: { message: 'Não foi possível conectar ao servidor.' } };
	}
}

export async function changePassword(payload: ChangePasswordPayload): Promise<Result<void>> {
	try {
		await changePasswordRequest(payload);
		return { ok: true, data: undefined };
	} catch (error) {
		if (error instanceof ApiError) {
			return {
				ok: false,
				error: {
					status: error.status,
					message: error.message || 'Não foi possível alterar a senha.'
				}
			};
		}
		return { ok: false, error: { message: 'Não foi possível conectar ao servidor.' } };
	}
}
