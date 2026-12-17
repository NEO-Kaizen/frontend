import { createServer, type Server } from 'node:http';
import {
	expect,
	test,
	type BrowserContext,
	type Locator,
	type Page,
	type Request,
	type Response,
	type Route
} from '@playwright/test';
import { E2E_FRONTEND_ORIGIN, E2E_MOCK_API_ORIGIN } from './support/mock-api';
import {
	DUPLICATE_ERROR,
	DUPLICATE_ITEM_KEYS,
	DUPLICATE_ITEMS,
	DUPLICATE_RESPONSES,
	DUPLICATE_TRACKING_ROUTE,
	mockDuplicateRoutes
} from './support/duplicates';
import type { DuplicateAlertItem } from '../../src/lib/types/duplicate';
import type {
	PublicRequestDetails,
	RequesterRequestDetails
} from '../../src/lib/types/requester-tracking';

const PROTOCOL = 'MAAT-8K3P-9X2M';
const TRACKING_URL = `/acompanhar/${PROTOCOL}`;
const SECTION_NAME = 'Possíveis duplicidades';
const DUPLICATE_REQUEST_PATTERN = /\/requests\/[^/]+\/duplicates$/;
const TRACKING_RESPONSE_PATTERN = /\/requests\/[^/]+\/tracking$/;
const apiOrigin = E2E_MOCK_API_ORIGIN;
const frontendOrigin = E2E_FRONTEND_ORIGIN;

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
	},
	attachments: []
} satisfies PublicRequestDetails;

const { impacts, ...authenticatedBase } = publicDetails;
const authenticatedDetails = {
	...authenticatedBase,
	canCancel: false,
	canReopen: false,
	operational: {
		...impacts,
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
} satisfies RequesterRequestDetails;

let apiServer: Server;

// O mock cobre o /auth/me do server load do SvelteKit. A suíte usa uma porta
// dedicada (E2E_MOCK_API_URL, padrão 43171), separada do backend real.
// A origem é validada em support/mock-api.ts antes do webServer subir.
test.beforeAll(async () => {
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
				: pathname === '/notifications/unread-count'
					? { unreadCount: 0 }
					: pathname === '/notifications'
						? { items: [], nextCursor: null }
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
		// O app e o mock usam o mesmo host (ver playwright.rf16.config.ts), então
		// o cookie de sessão é same-site e chega ao GET de duplicidade. Cookies
		// ignoram a porta, mas não o host (localhost != 127.0.0.1).
		await context.addCookies([
			{ name: 'session_id', value: 'rf16-session-fixture', url: frontendOrigin }
		]);
	}

	await page.goto(TRACKING_URL);
	// Os headings abaixo são o marcador de hidratação: no público, o form de
	// validação só aparece depois do `$effect`; no autenticado, o heading da
	// Demanda só aparece depois do carregamento client-side.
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

function isDuplicateRequest(request: Request): boolean {
	return request.method() === 'GET' && DUPLICATE_REQUEST_PATTERN.test(request.url());
}

function captureDuplicateRequests(page: Page): Request[] {
	const requests: Request[] = [];
	page.on('request', (request) => {
		if (isDuplicateRequest(request)) requests.push(request);
	});
	return requests;
}

function waitForDuplicateResponse(page: Page): Promise<Response> {
	return page.waitForResponse((response) => isDuplicateRequest(response.request()), {
		timeout: 12_000
	});
}

async function expectNoToast(page: Page): Promise<void> {
	// Janela curta: o toast se remove em 4 s e o retry padrão de 5 s poderia
	// mascarar um toast transitório que apareceu logo após a resposta.
	await expect(page.locator('.toast-host .toast-item')).toHaveCount(0, { timeout: 1_000 });
}

function metadataValue(card: Locator, label: string): Locator {
	return card.locator('dl > div').filter({ hasText: label }).locator('dd');
}

async function expectRelatedItems(
	section: Locator,
	items: readonly DuplicateAlertItem[]
): Promise<void> {
	await expect(section.getByRole('list')).toHaveCount(1);

	const cards = section.locator('ul > li');
	await expect(cards).toHaveCount(items.length);

	for (const [index, item] of items.entries()) {
		const card = cards.nth(index);
		await expect(card.getByRole('heading', { level: 3 })).toHaveText(item.title);
		await expect(card.locator('.duplicate-summary')).toHaveText(item.summary);
		await expect(metadataValue(card, 'Categoria')).toHaveText(item.category);
		await expect(metadataValue(card, 'Status')).toHaveText(item.status);
		await expect(metadataValue(card, 'Período')).toHaveText(item.period);
	}
}

const trackingScenarios = [
	{ name: 'high', scenario: 'high' as const },
	{ name: 'none', scenario: 'none' as const },
	{
		name: 'medium',
		scenario: { body: { confidence: 'medium', items: [DUPLICATE_ITEMS.open] } }
	},
	{
		name: 'high-empty',
		scenario: { body: { confidence: 'high', items: [] } }
	},
	{ name: 'error', scenario: 'error' as const }
];

for (const flow of ['public', 'authenticated'] as const) {
	test.describe(`RF16 #271 — Acompanhamento ${flow}`, () => {
		for (const { name, scenario } of trackingScenarios) {
			test(`seção com cenário ${name}`, async ({ page, context }) => {
				await setupTracking(page, flow);
				await mockDuplicateRoutes(page, { tracking: scenario }, { headers: corsHeaders });

				const duplicateRequests = captureDuplicateRequests(page);
				const duplicateResponse = waitForDuplicateResponse(page);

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
				if (flow === 'authenticated') {
					expect(request.headers()['cookie']).toContain('session_id=rf16-session-fixture');
				}

				const response = await duplicateResponse;
				expect(response.status()).toBe(name === 'error' ? DUPLICATE_ERROR.statusCode : 200);

				const section = page.getByRole('region', { name: SECTION_NAME });
				if (name === 'high') {
					await expect(section).toBeVisible();
					await expect(section.locator('details')).toHaveAttribute('open', '');
					await expectRelatedItems(section, DUPLICATE_RESPONSES.high.items);
					await expect(section).not.toContainText(PROTOCOL);
					for (const item of DUPLICATE_RESPONSES.high.items) {
						await expect(section).not.toContainText(item.publicId);
					}
					expect(
						await section.evaluate((element) => element.contains(document.activeElement))
					).toBe(false);
				} else {
					await expect(section).toHaveCount(0);
					await expectNoToast(page);
					if (name === 'error') {
						await expect(page.getByText(DUPLICATE_ERROR.message)).toHaveCount(0);
					}
				}

				// O detalhe carrega mesmo com erro de duplicidade.
				await expect(page.getByRole('heading', { name: publicDetails.demand.title })).toBeVisible();
			});
		}
	});
}

test('RF16 #271 — consulta de duplicidade não bloqueia o detalhe e ocorre após o tracking', async ({
	page,
	context
}) => {
	await setupTracking(page, 'public');

	let releaseDuplicate!: () => void;
	const duplicateGate = new Promise<void>((resolve) => {
		releaseDuplicate = resolve;
	});

	await page.route(DUPLICATE_TRACKING_ROUTE, async (route) => {
		if (route.request().method() !== 'GET') {
			await route.fallback();
			return;
		}
		await duplicateGate;
		await fulfillApi(route, DUPLICATE_RESPONSES.high);
	});

	const events: string[] = [];
	page.on('response', (response) => {
		if (TRACKING_RESPONSE_PATTERN.test(response.url())) events.push('tracking-response');
	});
	page.on('request', (request) => {
		if (isDuplicateRequest(request)) events.push('duplicates-request');
	});

	await openTracking(page, context, 'public');
	await expect(page.getByRole('heading', { name: publicDetails.demand.title })).toBeVisible();
	await expect
		.poll(() => events.indexOf('duplicates-request'), { timeout: 12_000 })
		.toBeGreaterThanOrEqual(0);

	expect(events).toContain('tracking-response');
	expect(events.indexOf('tracking-response')).toBeLessThan(events.indexOf('duplicates-request'));

	releaseDuplicate();
	await expect(page.getByRole('region', { name: SECTION_NAME })).toBeVisible();
});

test('RF16 #271 — serviço entrega somente a allowlist pública', async ({ page }) => {
	const items = [
		{
			publicId: 'public-1',
			title: 'Título público',
			summary: 'Resumo público',
			category: 'Automação',
			status: 'Em andamento',
			period: '2026-Q4',
			protocol: 'MAAT-SECRETO',
			score: 0.99,
			requesterEmail: 'terceiro@example.com'
		}
	];

	await mockDuplicateRoutes(
		page,
		{ tracking: { body: { confidence: 'high', items } } },
		{ headers: corsHeaders }
	);
	await page.goto('/');

	const result = await page.evaluate(async (protocol) => {
		const loadModule = (path: string) => import(path);
		const service = (await loadModule(
			'/src/lib/services/tracking-duplicates.service.ts'
		)) as typeof import('../../src/lib/services/tracking-duplicates.service');

		return service.getRelatedTrackingRequests(protocol, {
			name: 'Ana Souza',
			email: 'ana.souza@example.com',
			protocol,
			verifiedAt: '2026-11-27T12:00:00.000Z'
		});
	}, PROTOCOL);

	expect(result).toHaveLength(1);
	expect(Object.keys(result[0]).sort()).toEqual([...DUPLICATE_ITEM_KEYS].sort());
});

test('RF16 #271 — não exibe mais de três itens públicos', async ({ page, context }) => {
	await setupTracking(page, 'public');
	const items = [
		...DUPLICATE_RESPONSES.high.items,
		...DUPLICATE_RESPONSES.high.items.map((item, index) => ({
			...item,
			publicId: `fake-item-${index}`
		}))
	];

	await mockDuplicateRoutes(
		page,
		{ tracking: { body: { confidence: 'high', items } } },
		{ headers: corsHeaders }
	);

	const duplicateRequests = captureDuplicateRequests(page);
	const duplicateResponse = waitForDuplicateResponse(page);

	await openTracking(page, context, 'public');
	await expect.poll(() => duplicateRequests.length, { timeout: 12_000 }).toBe(1);
	expect((await duplicateResponse).status()).toBe(200);
	await expect(page.getByRole('region', { name: SECTION_NAME }).locator('ul > li')).toHaveCount(3);
});

test('RF16 #271 — seção inicia aberta e recolhe pelo teclado', async ({ page, context }) => {
	await setupTracking(page, 'public');
	await mockDuplicateRoutes(page, { tracking: 'high' }, { headers: corsHeaders });

	await openTracking(page, context, 'public');

	const section = page.getByRole('region', { name: SECTION_NAME });
	await expect(section).toBeVisible();
	const details = section.locator('details');
	const summary = section.locator('summary');

	await expect(details).toHaveAttribute('open', '');
	await expect(section.locator('ul > li')).toHaveCount(3);

	await summary.click();
	await expect(details).not.toHaveAttribute('open', '');
	await expect(section.locator('ul')).toBeHidden();

	await summary.focus();
	await page.keyboard.press('Enter');
	await expect(details).toHaveAttribute('open', '');
	await expect(section.locator('ul > li')).toHaveCount(3);

	await page.keyboard.press('Space');
	await expect(details).not.toHaveAttribute('open', '');
	await expect(section.locator('ul')).toBeHidden();
});
