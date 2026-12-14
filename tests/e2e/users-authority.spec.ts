import { createServer, type IncomingMessage, type Server } from 'node:http';
import { expect, test } from '@playwright/test';
import { E2E_FRONTEND_ORIGIN, E2E_MOCK_API_ORIGIN } from './support/mock-api';

// Regressão #414: em /usuarios, um Administrador (perfil base) não conseguia
// editar usuários Analista porque `request:sla_pause` faltava em
// PERMISSION_KEYS do frontend — o sanitizador de sessão descartava a
// concessão `all` do ator e a contenção de autoridade falhava contra o perfil
// Analista (`assigned`) vindo cru de GET /profiles.
//
// Este spec reproduz o contrato real do backend com um mock HTTP próprio:
// /auth/me e /profiles carregam `request:sla_pause` independentemente da lista
// de chaves conhecida pelo frontend, como acontece contra a API real.

const frontendOrigin = E2E_FRONTEND_ORIGIN;
const ADMIN_ID = '10';
const ANALYST_USER_ID = '20';

const corsHeaders = {
	'Access-Control-Allow-Origin': frontendOrigin,
	'Access-Control-Allow-Credentials': 'true',
	'Access-Control-Allow-Headers': 'Content-Type',
	'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
	Vary: 'Origin'
};

const GLOBAL_KEYS = [
	'request:create',
	'request:status_override',
	'reports:read',
	'assignee_directory:read',
	'user:read',
	'user:manage',
	'profile:read',
	'profile:manage',
	'theme:read',
	'theme:manage',
	'category:read',
	'category:manage',
	'status:read',
	'status:manage',
	'portal_setting:read',
	'portal_setting:manage',
	'prioritization_config:read',
	'prioritization_config:manage',
	'sla_policy:read',
	'sla_policy:manage'
];

const OWN_KEYS = ['request:track', 'pending_item:respond', 'conversation:reply'];

// Contrato do backend (catálogo completo): Administrador tem todas as chaves.
const ALL_KEYS = [
	'request:create',
	'request:track',
	'request:read',
	'request:write',
	'request:assign',
	'request:status_change',
	'request:status_override',
	'request:sla_pause',
	'queue:read',
	'queue:export',
	'reports:read',
	'triage:read',
	'triage:write',
	'mapping:read',
	'mapping:write',
	'prioritization:write',
	'pending_item:read',
	'pending_item:write',
	'pending_item:review',
	'pending_item:respond',
	'internal_note:read',
	'internal_note:write',
	'audit:read',
	'assignee_directory:read',
	'user:read',
	'user:manage',
	'profile:read',
	'profile:manage',
	'theme:read',
	'theme:manage',
	'category:read',
	'category:manage',
	'status:read',
	'status:manage',
	'portal_setting:read',
	'portal_setting:manage',
	'prioritization_config:read',
	'prioritization_config:manage',
	'conversation:read',
	'conversation:write',
	'conversation:reply',
	'sla_policy:read',
	'sla_policy:manage'
];

type Grant = { key: string; custody: string };

const adminPermissions: Grant[] = ALL_KEYS.map((key) => ({
	key,
	custody: GLOBAL_KEYS.includes(key) ? 'global' : OWN_KEYS.includes(key) ? 'own' : 'all'
}));

const analystPermissions: Grant[] = [
	{ key: 'request:create', custody: 'global' },
	{ key: 'assignee_directory:read', custody: 'global' },
	...OWN_KEYS.map((key) => ({ key, custody: 'own' })),
	...[
		'request:read',
		'request:write',
		'request:status_change',
		'request:sla_pause',
		'queue:read',
		'triage:read',
		'triage:write',
		'mapping:read',
		'mapping:write',
		'prioritization:write',
		'pending_item:read',
		'pending_item:write',
		'pending_item:review',
		'internal_note:read',
		'internal_note:write',
		'conversation:read',
		'conversation:write'
	].map((key) => ({ key, custody: 'assigned' }))
];

const sessionBlock = {
	idleTimeoutSeconds: 1800,
	warningBeforeSeconds: 60,
	expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
	serverTime: new Date().toISOString()
};

const adminPayload = {
	id: ADMIN_ID,
	name: 'Admin Teste',
	email: 'admin@exemplo.invalid',
	avatarUrl: null,
	profile: { id: '3', name: 'Administrador', isRoot: false },
	mustChangePassword: false,
	permissions: adminPermissions,
	session: sessionBlock
};

const profilesPayload = [
	{
		id: '1',
		name: 'Solicitante',
		description: 'Acesso às próprias solicitações.',
		isActive: true,
		isRoot: false,
		isAssignableTriage: false,
		isAssignableMapping: false,
		userCount: 1,
		permissions: [
			{ key: 'request:create', custody: 'global' },
			...OWN_KEYS.map((key) => ({ key, custody: 'own' }))
		]
	},
	{
		id: '2',
		name: 'Analista',
		description: 'Atendimento das solicitações atribuídas.',
		isActive: true,
		isRoot: false,
		isAssignableTriage: true,
		isAssignableMapping: true,
		userCount: 1,
		permissions: analystPermissions
	},
	{
		id: '3',
		name: 'Administrador',
		description: 'Administração de usuários e configurações.',
		isActive: true,
		isRoot: false,
		isAssignableTriage: false,
		isAssignableMapping: false,
		userCount: 1,
		permissions: adminPermissions
	}
];

const analystSummary = {
	id: ANALYST_USER_ID,
	fullName: 'Ana Analista',
	email: 'ana.analista@exemplo.invalid',
	avatarUrl: null,
	profile: { id: '2', name: 'Analista' },
	isActive: true,
	mustChangePassword: false,
	createdAt: '2026-01-01T12:00:00.000Z'
};

const usersPayload = {
	data: [
		analystSummary,
		{
			...analystSummary,
			id: '21',
			fullName: 'Sara Solicitante',
			email: 'sara@exemplo.invalid',
			profile: { id: '1', name: 'Solicitante' }
		}
	],
	page: 1,
	pageSize: 10,
	total: 2,
	totalPages: 1
};

const analystDetail = {
	id: ANALYST_USER_ID,
	fullName: 'Ana Analista',
	email: 'ana.analista@exemplo.invalid',
	avatarUrl: null,
	profile: { id: '2', name: 'Analista' },
	requester: {
		area: 'Operações',
		department: null,
		manager: 'Carlos Lima',
		additionalContact: null
	},
	professional: {
		jobTitle: 'Analista',
		specialties: ['Automação'],
		attendedCategoryIds: [1],
		notes: null
	}
};

let apiServer: Server;

async function readBody(request: IncomingMessage): Promise<unknown> {
	const chunks: Buffer[] = [];
	for await (const chunk of request) chunks.push(chunk as Buffer);
	const raw = Buffer.concat(chunks).toString('utf8');
	try {
		return raw ? JSON.parse(raw) : {};
	} catch {
		return {};
	}
}

test.beforeAll(async () => {
	apiServer = createServer(async (request, response) => {
		const url = new URL(request.url ?? '/', E2E_MOCK_API_ORIGIN.origin);
		const path = url.pathname;
		const method = request.method ?? 'GET';

		const send = (status: number, body: unknown, headers: Record<string, string> = {}) => {
			response.writeHead(status, {
				...corsHeaders,
				'Content-Type': 'application/json',
				'Cache-Control': 'no-store',
				...headers
			});
			response.end(JSON.stringify(body));
		};

		if (method === 'OPTIONS') {
			response.writeHead(204, corsHeaders);
			response.end();
			return;
		}

		const isAdminSession = (request.headers.cookie ?? '').includes(`session_id=${ADMIN_ID}`);

		if (path === '/auth/login' && method === 'POST') {
			const body = (await readBody(request)) as { email?: string; password?: string };
			if (body.email === 'admin@exemplo.invalid' && body.password === 'admin') {
				send(200, adminPayload, {
					'Set-Cookie': `session_id=${ADMIN_ID}; Path=/; HttpOnly; SameSite=Lax`
				});
				return;
			}
			send(401, { statusCode: 401, message: 'Credenciais inválidas.' });
			return;
		}

		if (path === '/auth/me' && method === 'GET') {
			if (isAdminSession) {
				send(200, adminPayload);
			} else {
				send(401, { statusCode: 401, message: 'Token não fornecido', code: 'unauthenticated' });
			}
			return;
		}

		if ((path === '/auth/touch' || path === '/auth/session/touch') && method === 'POST') {
			send(200, { session: sessionBlock });
			return;
		}

		if (path === '/profiles' && method === 'GET') {
			send(200, profilesPayload);
			return;
		}

		if (path === '/notifications/unread-count' && method === 'GET') {
			send(200, { unreadCount: 0 });
			return;
		}

		if (path === '/users/metrics' && method === 'GET') {
			send(200, { total: 2, active: 2, pending: 0, admins: 1 });
			return;
		}

		if (path === '/users' && method === 'GET') {
			send(200, usersPayload);
			return;
		}

		if (path === `/users/${ANALYST_USER_ID}` && (method === 'GET' || method === 'PUT')) {
			if (method === 'PUT') await readBody(request);
			send(200, analystDetail);
			return;
		}

		console.log(`[mock-users-authority] ${method} ${path} -> 404`);
		send(404, { statusCode: 404, message: 'Rota não mockada.' });
	});

	await new Promise<void>((resolve) => {
		apiServer.listen(Number(E2E_MOCK_API_ORIGIN.port), E2E_MOCK_API_ORIGIN.hostname, resolve);
	});
});

test.afterAll(async () => {
	await new Promise<void>((resolve, reject) => {
		apiServer.close((error) => (error ? reject(error) : resolve()));
	});
});

test('Administrador consegue abrir e salvar a edição de um Analista (#414)', async ({ page }) => {
	await page.goto('/');
	await page.getByText(/Realizar Login/).click();
	await page.locator('input[type="email"]').fill('admin@exemplo.invalid');
	await page.locator('input[type="password"]').fill('admin');
	await page.getByRole('button', { name: 'Entrar' }).click();

	await page.goto('/usuarios');
	await expect(page.getByRole('heading', { name: 'Gerenciamento de Usuários' })).toBeVisible();

	const row = page.locator('tr', { hasText: 'Ana Analista' });
	await expect(row).toBeVisible();

	const menuButton = page.getByRole('button', { name: 'Mais opções para Ana Analista' });
	await expect(menuButton).toBeEnabled();

	const screenshot = process.env.E2E_SCREENSHOT;
	if (screenshot) await page.screenshot({ path: screenshot });

	// O clique pode cair antes da hidratação do SvelteKit; repetir até o menu abrir.
	await page.waitForLoadState('networkidle');
	const editItem = page.getByText('Alterar dados', { exact: true });
	for (
		let attempt = 0;
		attempt < 10 && !(await editItem.isVisible().catch(() => false));
		attempt++
	) {
		await menuButton.click();
		await page.waitForTimeout(300);
	}
	await expect(editItem).toBeVisible();
	await editItem.click();

	await expect(page.getByText('Alterar dados de Ana Analista')).toBeVisible();
	await page.getByRole('button', { name: 'Salvar alterações' }).click();

	await expect(
		page.getByText('Dados administrativos de "Ana Analista" atualizados com sucesso.')
	).toBeVisible();
});
