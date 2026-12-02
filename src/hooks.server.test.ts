import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';

const auth = vi.hoisted(() => ({ getMe: vi.fn() }));
const portalConfig = vi.hoisted(() => ({ loadPortalConfig: vi.fn() }));

vi.mock('$app/paths', () => ({ base: '/server03/staging' }));
vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$env/dynamic/public', () => ({ env: {} }));
vi.mock('$lib/services/auth.service', () => auth);
vi.mock('$lib/config/portal-config.service', () => portalConfig);

import { handle } from './hooks.server';

function makeEvent(sessionId: string | null) {
	const cookies = {
		get: vi.fn(() => sessionId ?? undefined),
		delete: vi.fn()
	};

	const event = {
		cookies,
		fetch: vi.fn(),
		locals: {},
		request: new Request('https://example.test/server03/staging/'),
		url: new URL('https://example.test/server03/staging/')
	} as unknown as RequestEvent;

	const resolve = vi.fn(async () => new Response('ok'));

	return { event, resolve, cookies };
}

async function runHandle(
	event: RequestEvent,
	resolve: (event: RequestEvent) => Promise<Response>
): Promise<Response> {
	return await handle({ event, resolve } as never);
}

describe('hooks.server handle', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		portalConfig.loadPortalConfig.mockResolvedValue({});
	});

	it('apaga o cookie de sessão quando /auth/me responde 401', async () => {
		auth.getMe.mockResolvedValue({
			ok: false,
			error: { status: 401, message: 'Sessão expirada ou inválida.' }
		});
		const { event, resolve, cookies } = makeEvent('sessao-antiga');

		await runHandle(event, resolve);

		expect(event.locals.user).toBeNull();
		expect(cookies.delete).toHaveBeenCalledWith('session_id', { path: '/server03/staging/' });
		expect(resolve).toHaveBeenCalledWith(event);
	});

	it('mantém o cookie quando /auth/me confirma a sessão', async () => {
		auth.getMe.mockResolvedValue({
			ok: true,
			data: {
				id: '1',
				name: 'Maria',
				email: 'maria@neo.com',
				role: 'Solicitante',
				mustChangePassword: false
			}
		});
		const { event, resolve, cookies } = makeEvent('sessao-valida');

		await runHandle(event, resolve);

		expect(event.locals.user).toEqual(expect.objectContaining({ id: '1' }));
		expect(cookies.delete).not.toHaveBeenCalled();
	});

	it('não apaga o cookie em falha que não seja 401', async () => {
		auth.getMe.mockResolvedValue({
			ok: false,
			error: { message: 'Não foi possível validar a sessão.' }
		});
		const { event, resolve, cookies } = makeEvent('sessao-incerta');

		await runHandle(event, resolve);

		expect(cookies.delete).not.toHaveBeenCalled();
	});
});
