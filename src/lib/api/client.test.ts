import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/public', () => ({ env: { PUBLIC_API_URL: 'http://localhost:3000' } }));
vi.mock('$app/environment', () => ({ browser: true }));

describe('apiFetch session expiration', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('emite um único evento para 401 session_expired', async () => {
		const { apiFetch } = await import('./client');
		const events = await import('$lib/utils/session-events');
		events.resetSessionExpired();
		const handler = vi.fn();
		const unsubscribe = events.onSessionExpired(handler);
		vi.stubGlobal(
			'fetch',
			vi.fn().mockImplementation(() =>
				Promise.resolve(
					new Response(JSON.stringify({ code: 'session_expired', message: 'expirada' }), {
						status: 401,
						headers: { 'content-type': 'application/json' }
					})
				)
			)
		);

		await expect(apiFetch('/teste')).rejects.toMatchObject({
			status: 401,
			code: 'session_expired'
		});
		await expect(apiFetch('/teste')).rejects.toMatchObject({
			status: 401,
			code: 'session_expired'
		});

		expect(handler).toHaveBeenCalledTimes(1);
		expect(events.isSessionExpired()).toBe(true);
		unsubscribe();
	});

	it('não emite evento para 401 unauthenticated', async () => {
		const { apiFetch } = await import('./client');
		const events = await import('$lib/utils/session-events');
		events.resetSessionExpired();
		const handler = vi.fn();
		const unsubscribe = events.onSessionExpired(handler);
		vi.stubGlobal(
			'fetch',
			vi.fn().mockImplementation(() =>
				Promise.resolve(
					new Response(JSON.stringify({ code: 'unauthenticated', message: 'sem sessão' }), {
						status: 401,
						headers: { 'content-type': 'application/json' }
					})
				)
			)
		);

		await expect(apiFetch('/teste')).rejects.toMatchObject({
			status: 401,
			code: 'unauthenticated'
		});

		expect(handler).not.toHaveBeenCalled();
		expect(events.isSessionExpired()).toBe(false);
		unsubscribe();
	});

	it('preserva code e fields do envelope plano (RF29: 422)', async () => {
		const { apiFetch } = await import('./client');
		vi.stubGlobal(
			'fetch',
			vi.fn().mockImplementation(() =>
				Promise.resolve(
					new Response(
						JSON.stringify({
							status: 'error',
							statusCode: 422,
							code: 'validation_error',
							message: 'Validação falhou',
							fields: {
								exitStatus: 'Solicitação não aderente ao escopo não pode ter saída Elegível.'
							}
						}),
						{ status: 422, headers: { 'content-type': 'application/json' } }
					)
				)
			)
		);

		await expect(apiFetch('/teste')).rejects.toMatchObject({
			status: 422,
			code: 'validation_error',
			message: 'Validação falhou',
			fields: {
				exitStatus: 'Solicitação não aderente ao escopo não pode ter saída Elegível.'
			}
		});
	});

	it('preserva o code do 409 request_triage_conflict (RF29)', async () => {
		const { apiFetch } = await import('./client');
		vi.stubGlobal(
			'fetch',
			vi.fn().mockImplementation(() =>
				Promise.resolve(
					new Response(
						JSON.stringify({
							status: 'error',
							statusCode: 409,
							code: 'request_triage_conflict',
							message: 'Conclua a priorização antes de finalizar a triagem.'
						}),
						{ status: 409, headers: { 'content-type': 'application/json' } }
					)
				)
			)
		);

		await expect(apiFetch('/teste')).rejects.toMatchObject({
			status: 409,
			code: 'request_triage_conflict',
			message: 'Conclua a priorização antes de finalizar a triagem.'
		});
	});
});
