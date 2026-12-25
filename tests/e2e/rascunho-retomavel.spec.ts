import { createServer, type Server } from 'node:http';
import { expect, test, type BrowserContext } from '@playwright/test';
import type { RequestDraftPayload } from '../../src/lib/types/request';

// Suíte RF19: mock HTTP stateful de `/requests/draft`, sem backend nem dados reais.
const API_PORT = Number(process.env.E2E_RF19_API_PORT ?? 43174);
const FRONTEND_PORT = Number(process.env.E2E_RF19_FRONTEND_PORT ?? 5198);
const API_ORIGIN = `http://localhost:${API_PORT}`;
const FRONTEND_ORIGIN = `http://localhost:${FRONTEND_PORT}`;

const corsHeaders = {
	'Access-Control-Allow-Origin': FRONTEND_ORIGIN,
	'Access-Control-Allow-Credentials': 'true',
	'Access-Control-Allow-Headers': 'Content-Type',
	'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
	Vary: 'Origin'
};

function sessionPayload() {
	return {
		id: 'user-ficticio',
		name: 'Ana Souza',
		email: 'ana.souza@example.com',
		avatarUrl: null,
		profile: { id: 'perfil-ficticio', name: 'Solicitante', isRoot: false },
		mustChangePassword: false,
		permissions: [{ key: 'request:create', custody: 'own' }],
		session: {
			idleTimeoutSeconds: 1800,
			warningBeforeSeconds: 60,
			expiresAt: new Date(Date.now() + 1800_000).toISOString(),
			serverTime: new Date().toISOString()
		}
	};
}

function buildDraft(additionalContact: string): RequestDraftPayload {
	return {
		version: 1,
		identification: {
			fullName: 'Ana Souza',
			corporateEmail: 'ana.souza@example.com',
			area: 'Operações',
			department: 'Atendimento',
			manager: 'João Souza',
			additionalContact
		},
		demand: {
			title: '',
			category: '',
			processName: '',
			requestType: '',
			description: '',
			problem: '',
			justification: '',
			expectedResult: ''
		},
		operational: {
			processDescription: '',
			processSteps: '',
			systemsUsed: '',
			executionFrequency: '',
			volumetry: '',
			peopleInvolved: '',
			averageExecutionTime: '',
			monthlyEffortHours: '',
			hasManualControls: '',
			hasManualControlsDetail: '',
			mainRisks: '',
			clientImpact: '',
			operationalImpact: '',
			desiredDeadline: '',
			perceivedCriticality: ''
		},
		complementary: {
			hasProcessDocumentation: '',
			hasProcessDocumentationDetail: '',
			hasSimilarSolution: '',
			hasSimilarSolutionDetail: '',
			dependsOnOtherAreas: '',
			dependsOnOtherAreasDetail: '',
			handlesRestrictedInfo: '',
			handlesRestrictedInfoDetail: '',
			additionalNotes: '',
			files: [],
			preferredSchedule: []
		},
		currentStep: 1,
		completedSteps: [],
		visitedSteps: [1]
	};
}

function buildDraftAtStep(currentStep: number, additionalContact = 'Contato salvo no servidor') {
	const draft = buildDraft(additionalContact);
	const completedSteps = Array.from({ length: currentStep - 1 }, (_, index) => index + 1);
	const visitedSteps = Array.from({ length: currentStep }, (_, index) => index + 1);
	return { ...draft, currentStep, completedSteps, visitedSteps };
}

let serverDraft: RequestDraftPayload | null = null;
let serverUpdatedAt: string | null = null;
let putPayloads: RequestDraftPayload[] = [];

function readJson(request: import('node:http').IncomingMessage): Promise<unknown> {
	return new Promise((resolve, reject) => {
		const chunks: Buffer[] = [];
		request.on('data', (chunk: Buffer) => chunks.push(chunk));
		request.on('end', () => {
			try {
				const raw = Buffer.concat(chunks).toString('utf8');
				resolve(raw ? JSON.parse(raw) : null);
			} catch (error) {
				reject(error);
			}
		});
		request.on('error', reject);
	});
}

let apiServer: Server;

test.beforeAll(async () => {
	apiServer = createServer(async (request, response) => {
		const send = (status: number, body?: unknown) => {
			response.writeHead(status, {
				...corsHeaders,
				...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
				'Cache-Control': 'no-store'
			});
			response.end(body === undefined ? undefined : JSON.stringify(body));
		};

		if (request.method === 'OPTIONS') {
			send(204);
			return;
		}

		const pathname = new URL(request.url ?? '/', API_ORIGIN).pathname;

		try {
			if (pathname === '/auth/me' || pathname === '/auth/login') {
				send(200, sessionPayload());
				return;
			}
			if (pathname === '/portal-config') {
				send(200, { solicitationMode: 'AUTHENTICATED' });
				return;
			}
			if (pathname === '/users/me') {
				send(404, { message: 'Perfil não cadastrado.' });
				return;
			}
			if (pathname === '/requests/draft') {
				if (request.method === 'GET') {
					send(200, { draft: serverDraft, updatedAt: serverUpdatedAt });
					return;
				}
				if (request.method === 'PUT') {
					const body = (await readJson(request)) as { draft?: RequestDraftPayload };
					if (!body?.draft) {
						send(400, { message: 'Payload inválido.' });
						return;
					}
					serverDraft = body.draft;
					serverUpdatedAt = new Date().toISOString();
					putPayloads.push(body.draft);
					send(200, { draft: serverDraft, updatedAt: serverUpdatedAt });
					return;
				}
				if (request.method === 'DELETE') {
					serverDraft = null;
					serverUpdatedAt = null;
					send(204);
					return;
				}
			}
			if (pathname === '/notifications/unread-count') {
				send(200, { unreadCount: 0 });
				return;
			}
			send(404, { message: 'Não encontrado.' });
		} catch {
			send(500, { message: 'Falha no mock.' });
		}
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

test.beforeEach(() => {
	serverDraft = null;
	serverUpdatedAt = null;
	putPayloads = [];
});

async function openForm(context: BrowserContext) {
	await context.addCookies([
		{ name: 'session_id', value: 'sessao-ficticia', url: FRONTEND_ORIGIN }
	]);
	const page = await context.newPage();
	await page.goto('/solicitacao');
	await expect(page.getByRole('heading', { name: 'Cadastre sua Solicitação' })).toBeVisible();
	return page;
}

test.describe('RF19 — rascunho retomável', () => {
	test.use({ storageState: { cookies: [], origins: [] } });

	test('retoma no formulário o rascunho salvo no servidor', async ({ browser }) => {
		serverDraft = buildDraft('Contato salvo no servidor');
		serverUpdatedAt = new Date().toISOString();

		const context = await browser.newContext();
		const page = await openForm(context);

		await expect(page.getByLabel('Contato adicional')).toHaveValue('Contato salvo no servidor');

		// O estado hidratado não agenda PUT enquanto o usuário não editar.
		await page.waitForTimeout(1700);
		expect(putPayloads).toHaveLength(0);

		await context.close();
	});

	test('salva no servidor após editar e outro dispositivo retoma o rascunho', async ({
		browser
	}) => {
		const deviceA = await browser.newContext();
		const pageA = await openForm(deviceA);

		await pageA.getByLabel('Contato adicional').fill('Contato digitado no dispositivo A');

		await expect.poll(() => putPayloads.length).toBeGreaterThan(0);
		expect(putPayloads.at(-1)?.identification.additionalContact).toBe(
			'Contato digitado no dispositivo A'
		);

		const deviceB = await browser.newContext();
		const pageB = await openForm(deviceB);

		await expect(pageB.getByLabel('Contato adicional')).toHaveValue(
			'Contato digitado no dispositivo A'
		);

		await deviceA.close();
		await deviceB.close();
	});

	test('salva a Demanda antes de avançar de etapa', async ({ browser }) => {
		serverDraft = buildDraftAtStep(2);

		const context = await browser.newContext();
		const page = await openForm(context);

		await page
			.getByRole('textbox', { name: 'Título resumido da solicitação', exact: true })
			.fill('Automatizar conciliação bancária');

		await expect.poll(() => putPayloads.length).toBeGreaterThan(0);
		expect(putPayloads.at(-1)?.demand.title).toBe('Automatizar conciliação bancária');
		expect(putPayloads.at(-1)?.currentStep).toBe(2);

		await context.close();
	});

	test('salva o Operacional antes de avançar de etapa', async ({ browser }) => {
		serverDraft = buildDraftAtStep(3);

		const context = await browser.newContext();
		const page = await openForm(context);

		await page
			.getByRole('textbox', { name: 'Sistemas utilizados', exact: true })
			.fill('ERP fictício e planilhas');

		await expect.poll(() => putPayloads.length).toBeGreaterThan(0);
		expect(putPayloads.at(-1)?.operational.systemsUsed).toBe('ERP fictício e planilhas');
		expect(putPayloads.at(-1)?.currentStep).toBe(3);

		await context.close();
	});

	test('salva o Complementar antes de avançar de etapa', async ({ browser }) => {
		serverDraft = buildDraftAtStep(4);

		const context = await browser.newContext();
		const page = await openForm(context);

		await page
			.getByRole('textbox', { name: 'Observações adicionais', exact: true })
			.fill('Observação digitada antes do envio');

		await expect.poll(() => putPayloads.length).toBeGreaterThan(0);
		expect(putPayloads.at(-1)?.complementary.additionalNotes).toBe(
			'Observação digitada antes do envio'
		);
		expect(putPayloads.at(-1)?.currentStep).toBe(4);

		await context.close();
	});

	test('sem sessão a tela abre e o rascunho fica apenas no localStorage', async ({ browser }) => {
		const context = await browser.newContext();
		const page = await context.newPage();
		await page.goto('/solicitacao');
		await expect(page.getByRole('heading', { name: 'Cadastre sua Solicitação' })).toBeVisible();

		await page
			.getByRole('textbox', { name: 'Contato adicional', exact: true })
			.fill('Contato de visitante');

		await page.waitForTimeout(1800);
		expect(putPayloads).toHaveLength(0);

		const storedDraft = await page.evaluate(() => {
			const key = Object.keys(localStorage).find((name) =>
				name.startsWith('maat:solicitation-form:draft')
			);
			return key ? localStorage.getItem(key) : null;
		});
		expect(storedDraft).toContain('Contato de visitante');

		await context.close();
	});
});
