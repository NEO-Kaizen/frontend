import { createServer, type Server } from 'node:http';
import {
	expect,
	test,
	type BrowserContext,
	type Page,
	type Request,
	type Route
} from '@playwright/test';
import {
	DUPLICATE_API_URL,
	DUPLICATE_ERROR,
	DUPLICATE_RESPONSES,
	DUPLICATE_TRACKING_ROUTE
} from './support/duplicates';

const PROTOCOL = 'MAAT-8K3P-9X2M';
const TRACKING_URL = `/acompanhar/${PROTOCOL}`;
const SECTION_NAME = 'Solicitações com características em comum';
const apiOrigin = new URL(DUPLICATE_API_URL);
const frontendOrigin = `http://localhost:${process.env.E2E_FRONTEND_PORT ?? 5173}`;

// Os testes usam duas origens locais. Mesmo com mocks do Playwright, o browser
// exige respostas CORS válidas para chamadas com Content-Type JSON e identidade.
const corsHeaders = {
	'Access-Control-Allow-Origin': frontendOrigin,
	'Access-Control-Allow-Credentials': 'true',
	'Access-Control-Allow-Headers': 'Content-Type, X-Requester-Identity',
	'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
	Vary: 'Origin'
};

async function fulfillApi(route: Route, body: unknown, status = 200): Promise<void> {
	if (route.request().method() === 'OPTIONS') {
		await route.fulfill({ status: 204, headers: corsHeaders });
		return;
	}
	await route.fulfill({
		status,
		contentType: 'application/json',
		headers: { ...corsHeaders, 'Cache-Control': 'no-store' },
		body: JSON.stringify(body)
	});
}

async function mockTrackingDuplicates(
	page: Page,
	responseBody: unknown,
	status = 200
): Promise<void> {
	await page.route(DUPLICATE_TRACKING_ROUTE, (route) => {
		if (route.request().method() !== 'GET' && route.request().method() !== 'OPTIONS') {
			return route.fallback();
		}
		return fulfillApi(route, responseBody, status);
	});
}

const publicDetails = {
	protocol: PROTOCOL,
	status: 'Solicitação enviada',
	openedAt: '2026-11-20T12:00:00.000Z',
	lastUpdate: '2026-11-21T12:00:00.000Z',
	meeting: null,
	lastTechnicalMessage: null,
	requester: {
		fullName: 'Ana Souza',
		area: 'Financeiro',
		department: 'Operações',
		corporateEmail: 'ana.souza@example.com',
		manager: 'Carlos Lima',
		additionalContact: ''
	},
	demand: {
		title: 'Conciliação bancária mensal',
		processName: 'Conciliação',
		requestType: 'Automação',
		category: 'Automação',
		description: 'Conferência de extratos.',
		problem: 'Retrabalho no fechamento.',
		justification: 'Ganhar eficiência.',
		expectedResult: 'Conciliação automática.'
	},
	impacts: {
		mainRisks: 'Falha de conferência',
		clientImpact: 'Nenhum',
		operationalImpact: 'Redução de retrabalho',
		perceivedCriticality: 'Média',
		desiredDeadline: '2026-12-15T12:00:00.000Z'
	}
};

const authenticatedDetails = {
	...publicDetails,
	operational: {
		...publicDetails.impacts,
		processDescription: 'Conferência mensal.',
		processSteps: 'Verificar extratos.',
		systemsUsed: 'Sistema fictício',
		executionFrequency: 'Mensal',
		volumetry: 'Baixa',
		peopleInvolved: 2,
		averageExecutionTime: '2 horas',
		monthlyEffortHours: 2,
		hasManualControls: false
	},
	schedulePreferences: null,
	mappingDate: null,
	attachments: []
};

let apiServer: Server;

// Somente o /auth/me é atendido no servidor Node para cobrir o server load do
// SvelteKit. Playwright intercepta as demais chamadas HTTP no navegador.
// Use uma porta livre, por exemplo E2E_API_URL=http://localhost:43171.
test.beforeAll(async () => {
	if (!['localhost', '127.0.0.1'].includes(apiOrigin.hostname) || !apiOrigin.port) {
		throw new Error('Use E2E_API_URL=http://localhost:43171 para os testes da issue #271.');
	}

	apiServer = createServer((request, response) => {
		if (request.method === 'OPTIONS') {
			response.writeHead(204, corsHeaders);
			response.end();
			return;
		}
		const pathname = new URL(request.url ?? '/', apiOrigin).pathname;
		const data =
			pathname === '/auth/me'
				? {
						id: 'user-fixture',
						name: 'Ana Souza',
						email: 'ana.souza@example.com',
						avatarUrl: null,
						role: 'Solicitante',
						mustChangePassword: false
					}
				: {};
		response.writeHead(200, { ...corsHeaders, 'Content-Type': 'application/json' });
		response.end(JSON.stringify(data));
	});

	await new Promise<void>((resolve, reject) => {
		apiServer.once('error', reject);
		apiServer.listen(Number(apiOrigin.port), () => {
			apiServer.removeListener('error', reject);
			resolve();
		});
	});
});

test.afterAll(async () => {
	if (!apiServer?.listening) return;
	await new Promise<void>((resolve, reject) => {
		apiServer.close((error) => (error ? reject(error) : resolve()));
	});
});

type Flow = 'public' | 'authenticated';

async function setupTracking(page: Page, flow: Flow): Promise<void> {
	await page.route('**/requests/*/public/verify', (route) => {
		if (route.request().method() !== 'POST' && route.request().method() !== 'OPTIONS') {
			return route.fallback();
		}
		return fulfillApi(route, { protocol: PROTOCOL, canAccess: true });
	});

	await page.route('**/requests/*/tracking', (route) => {
		if (route.request().method() !== 'GET' && route.request().method() !== 'OPTIONS') {
			return route.fallback();
		}
		return fulfillApi(route, {
			mode: flow === 'public' ? 'public' : 'authenticated',
			details: flow === 'public' ? publicDetails : authenticatedDetails
		});
	});

	await page.route('**/requests/*/pending-items', (route) => {
		if (route.request().method() !== 'GET' && route.request().method() !== 'OPTIONS') {
			return route.fallback();
		}
		return fulfillApi(route, { batchId: null, requestAttachment: null, items: [] });
	});
}

async function openTracking(page: Page, context: BrowserContext, flow: Flow): Promise<void> {
	if (flow === 'authenticated') {
		await context.addCookies([
			{ name: 'session_id', value: 'rf16-session-fixture', url: frontendOrigin }
		]);
	}

	await page.goto(TRACKING_URL);
	await page.waitForLoadState('networkidle');

	if (flow === 'public') {
		await expect(page.getByRole('heading', { name: 'Acompanhar solicitação' })).toBeVisible();
		await page.getByLabel('Nome completo').fill('Ana Souza');
		await page.getByLabel('E-mail corporativo').fill('ana.souza@example.com');
		await page.getByRole('button', { name: 'Validar e acompanhar' }).click();
	} else {
		await expect(page.getByRole('heading', { name: 'Acompanhar solicitação' })).toHaveCount(0);
	}

	await expect(page.getByRole('heading', { name: publicDetails.demand.title })).toBeVisible();
}

for (const flow of ['public', 'authenticated'] as const) {
	test.describe(`RF16 #271 — Acompanhamento ${flow}`, () => {
		for (const scenario of ['medium', 'none', 'error'] as const) {
			test(`seção com cenário ${scenario}`, async ({ page, context }) => {
				await setupTracking(page, flow);
				await mockTrackingDuplicates(
					page,
					scenario === 'error' ? DUPLICATE_ERROR : DUPLICATE_RESPONSES[scenario],
					scenario === 'error' ? DUPLICATE_ERROR.statusCode : 200
				);

				const duplicateRequests: Request[] = [];
				page.on('request', (request) => {
					if (request.method() === 'GET' && /\/requests\/[^/]+\/duplicates$/.test(request.url())) {
						duplicateRequests.push(request);
					}
				});

				// A seção deve consultar a API após o tracking autorizado.
				// Poll com timeout curto evita 60 s de espera em caso de falha de rede.
				await openTracking(page, context, flow);
				await expect
					.poll(() => duplicateRequests.length, {
						message: 'O GET de duplicidade não foi disparado após a autorização.',
						timeout: 12_000
					})
					.toBe(1);

				const request = duplicateRequests[0];
				expect(request.headers()['x-requester-identity']).toBe(
					flow === 'public'
						? JSON.stringify({ name: 'Ana Souza', email: 'ana.souza@example.com' })
						: undefined
				);

				const section = page.getByRole('region', { name: SECTION_NAME });
				if (scenario === 'medium') {
					await expect(section).toBeVisible();
					await expect(section.locator('ul > li')).toHaveCount(
						DUPLICATE_RESPONSES.medium.items.length
					);
					await expect(section).toContainText(DUPLICATE_RESPONSES.medium.items[0].title);
					await expect(section).toContainText(DUPLICATE_RESPONSES.medium.items[0].summary);
					await expect(section).toContainText('Categoria');
					await expect(section).toContainText('Status');
					await expect(section).toContainText('Período');
					await expect(section).not.toContainText(PROTOCOL);
					for (const item of DUPLICATE_RESPONSES.medium.items) {
						await expect(section).not.toContainText(item.publicId);
					}
					expect(
						await section.evaluate((element) => element.contains(document.activeElement))
					).toBe(false);
				} else {
					await expect(section).toHaveCount(0);
					if (scenario === 'error') {
						await expect(page.getByText(DUPLICATE_ERROR.message)).toHaveCount(0);
					}
				}

				// O detalhe carrega mesmo com erro de duplicidade.
				await expect(page.getByRole('heading', { name: publicDetails.demand.title })).toBeVisible();
			});
		}
	});
}

test('RF16 #271 — não exibe mais de cinco itens públicos', async ({ page, context }) => {
	await setupTracking(page, 'public');
	const items = [
		...DUPLICATE_RESPONSES.medium.items,
		...DUPLICATE_RESPONSES.medium.items.map((item, index) => ({
			...item,
			publicId: `fake-item-${index}`
		}))
	];

	await mockTrackingDuplicates(page, { confidence: 'medium', items });

	let requestCount = 0;
	page.on('request', (request) => {
		if (request.method() === 'GET' && /\/requests\/[^/]+\/duplicates$/.test(request.url())) {
			requestCount += 1;
		}
	});
	await openTracking(page, context, 'public');
	await expect.poll(() => requestCount, { timeout: 12_000 }).toBe(1);
	await expect(page.getByRole('region', { name: SECTION_NAME }).locator('ul > li')).toHaveCount(5);
});
