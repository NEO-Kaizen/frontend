import { createServer, type Server } from 'node:http';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

// Massa fictícia: relógio controlado e API mockada, sem backend nem dados reais.
const TEST_TIME = new Date('2026-12-05T12:00:00.000Z');
const API_PORT = Number(process.env.E2E_RF23_API_PORT ?? 43172);
const FRONTEND_PORT = Number(process.env.E2E_RF23_FRONTEND_PORT ?? 5199);
const API_ORIGIN = `http://localhost:${API_PORT}`;
const FRONTEND_ORIGIN = `http://localhost:${FRONTEND_PORT}`;

const corsHeaders = {
	'Access-Control-Allow-Origin': FRONTEND_ORIGIN,
	'Access-Control-Allow-Credentials': 'true',
	'Access-Control-Allow-Headers': 'Content-Type',
	'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
	Vary: 'Origin'
};

function sessionPayload(expiresAt: string) {
	return {
		id: 'user-ficticio',
		name: 'Ana Souza',
		email: 'ana.souza@example.com',
		avatarUrl: null,
		profile: { id: 'perfil-ficticio', name: 'Analista', isRoot: false },
		mustChangePassword: false,
		permissions: [{ key: 'queue:read', custody: 'all' }],
		session: {
			idleTimeoutSeconds: 1800,
			warningBeforeSeconds: 10,
			expiresAt,
			serverTime: TEST_TIME.toISOString()
		}
	};
}

let apiServer: Server;

test.beforeAll(async () => {
	apiServer = createServer((request, response) => {
		if (request.method === 'OPTIONS') {
			response.writeHead(204, corsHeaders);
			response.end();
			return;
		}

		const pathname = new URL(request.url ?? '/', API_ORIGIN).pathname;
		const expiresAt = new Date(TEST_TIME.valueOf() + 120_000).toISOString();

		const body =
			pathname === '/auth/me' || pathname === '/auth/login'
				? sessionPayload(expiresAt)
				: pathname === '/auth/session/touch'
					? {
							session: {
								idleTimeoutSeconds: 1800,
								warningBeforeSeconds: 10,
								expiresAt: new Date(Date.now() + 1800_000).toISOString(),
								serverTime: new Date().toISOString()
							}
						}
					: pathname === '/queue'
						? { data: [], page: 1, pageSize: 10, total: 0, totalPages: 0, assignees: [] }
						: pathname === '/notifications/unread-count'
							? { unreadCount: 0 }
							: pathname === '/notifications'
								? { items: [], nextCursor: null }
								: {};

		response.writeHead(200, {
			...corsHeaders,
			'Content-Type': 'application/json',
			'Cache-Control': 'no-store'
		});
		response.end(JSON.stringify(body));
	});

	await new Promise<void>((resolve, reject) => {
		apiServer.once('error', reject);
		apiServer.listen(API_PORT, () => {
			apiServer.removeListener('error', reject);
			resolve();
		});
	});
});

test.afterAll(async () => {
	if (!apiServer?.listening) return;
	apiServer.closeAllConnections();
	await new Promise<void>((resolve, reject) => {
		apiServer.close((error) => (error ? reject(error) : resolve()));
	});
});

async function openAuthenticatedPage(context: BrowserContext): Promise<Page> {
	const page = await context.newPage();
	await page.clock.install({ time: TEST_TIME });
	await page.clock.pauseAt(TEST_TIME);
	await page.goto('/home');
	await expect(page.getByRole('heading', { name: /home|fila|solicita/i }).first()).toBeVisible();
	// Aguarda a hidratação: o monitor só começa a contar depois deste atributo.
	await expect(page.locator('[data-session-status="active"]')).toBeAttached();
	return page;
}

test.describe('RF23 — sessão por inatividade', () => {
	test.use({ storageState: { cookies: [], origins: [] } });

	test('avisa antes de expirar e Continuar sessão renova o prazo', async ({ browser }) => {
		const context = await browser.newContext();
		await context.addCookies([
			{ name: 'session_id', value: 'sessao-ficticia', url: FRONTEND_ORIGIN }
		]);
		const page = await openAuthenticatedPage(context);

		await page.clock.fastForward(115_000);
		const dialog = page.getByRole('alertdialog');
		await expect(dialog).toBeVisible();
		await expect(dialog).toContainText(/expirar por inatividade/);

		await dialog.getByRole('button', { name: 'Continuar sessão' }).click();
		await expect(dialog).toBeHidden();

		await context.close();
	});

	test('expira e cai no login com reason=idle e returnTo seguro', async ({ browser }) => {
		const context = await browser.newContext();
		await context.addCookies([
			{ name: 'session_id', value: 'sessao-ficticia', url: FRONTEND_ORIGIN }
		]);
		const page = await openAuthenticatedPage(context);

		await page.clock.fastForward(121_000);

		await expect(page).toHaveURL(/reason=idle/);
		await expect(page).toHaveURL(/returnTo=%2Fhome/);
		await expect(
			page.getByRole('status').filter({ hasText: 'Sua sessão expirou por inatividade' })
		).toBeVisible();

		await context.close();
	});

	test('duas abas sincronizam a expiração', async ({ browser }) => {
		const context = await browser.newContext();
		await context.addCookies([
			{ name: 'session_id', value: 'sessao-ficticia', url: FRONTEND_ORIGIN }
		]);

		const first = await openAuthenticatedPage(context);
		const second = await openAuthenticatedPage(context);

		await first.clock.fastForward(121_000);

		await expect(first).toHaveURL(/reason=idle/);
		await expect(second).toHaveURL(/reason=idle/);

		await context.close();
	});
});
