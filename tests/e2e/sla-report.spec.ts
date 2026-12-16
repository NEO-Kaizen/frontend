import { createServer, type IncomingMessage, type Server } from 'node:http';
import { expect, test, type Page } from '@playwright/test';

// RF15 (#373) — Relatório de SLA e gargalos. Massa fictícia e API mockada,
// sem backend nem dados reais. O mock imita as regras do contrato que afetam a
// tela: o período só muda os tempos; categoria/prioridade mudam também o acúmulo.
const API_PORT = Number(process.env.E2E_RF15_API_PORT ?? 43174);
const FRONTEND_PORT = Number(process.env.E2E_RF15_FRONTEND_PORT ?? 5198);
const API_ORIGIN = `http://localhost:${API_PORT}`;
const FRONTEND_ORIGIN = `http://localhost:${FRONTEND_PORT}`;
const REPORT_PATH = '/relatorios/sla';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const CALCULATED_AT = '2026-12-05T12:00:00.000Z';

const corsHeaders = {
	'Access-Control-Allow-Origin': FRONTEND_ORIGIN,
	'Access-Control-Allow-Credentials': 'true',
	'Access-Control-Allow-Headers': 'Content-Type',
	'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
	'Access-Control-Expose-Headers': 'Content-Disposition',
	Vary: 'Origin'
};

// --- Sessões fictícias (o valor do cookie escolhe o perfil) ---------------

type MockUser = 'gestor' | 'visualizador' | 'analista';

const USER_PERMISSIONS: Record<MockUser, Array<{ key: string; custody: string }>> = {
	gestor: [
		{ key: 'reports:read', custody: 'global' },
		{ key: 'queue:read', custody: 'all' },
		{ key: 'request:read', custody: 'all' }
	],
	visualizador: [{ key: 'reports:read', custody: 'global' }],
	analista: [
		{ key: 'queue:read', custody: 'assigned' },
		{ key: 'request:read', custody: 'assigned' }
	]
};

function sessionPayload(user: MockUser) {
	return {
		id: `user-${user}`,
		name: 'Pessoa Fictícia',
		email: `${user}@example.com`,
		avatarUrl: null,
		profile: { id: `perfil-${user}`, name: user, isRoot: false },
		mustChangePassword: false,
		permissions: USER_PERMISSIONS[user],
		session: {
			idleTimeoutSeconds: 1800,
			warningBeforeSeconds: 60,
			expiresAt: new Date(Date.now() + 1800_000).toISOString(),
			serverTime: new Date().toISOString()
		}
	};
}

function readUser(request: IncomingMessage): MockUser {
	const match = /(?:^|;\s*)session_id=([^;]+)/.exec(request.headers.cookie ?? '');
	const value = match?.[1];
	return value === 'visualizador' || value === 'analista' ? value : 'gestor';
}

// --- Relatório fictício ----------------------------------------------------

function stats(completedCount: number, averageMs: number, p90Ms: number) {
	return completedCount === 0
		? { completedCount: 0, averageMs: null, p90Ms: null }
		: { completedCount, averageMs, p90Ms };
}

function oldest(protocol: string, ageMs: number, statusId = 3, statusName = 'Em mapeamento') {
	return {
		protocol,
		statusId,
		statusName,
		enteredAt: new Date(Date.parse(CALCULATED_AT) - ageMs).toISOString(),
		ageMs
	};
}

function current(count: number, averageAgeMs: number | null, items: ReturnType<typeof oldest>[]) {
	return { count, averageAgeMs: count === 0 ? null : averageAgeMs, oldest: items };
}

function buildReport(params: URLSearchParams) {
	const from = params.get('from');
	const to = params.get('to');
	const categoryId = params.get('categoryId');
	const priorityId = params.get('priorityId');

	// Período sem solicitações criadas: só os tempos zeram.
	const isEmptyPeriod = to !== null && to < '2026-01-01';
	// Recorte por categoria: muda tempos e acúmulo (Triagem passa a acumular mais).
	const isCategory = categoryId === '2';
	const count = (value: number) => (isEmptyPeriod ? 0 : isCategory ? Math.ceil(value / 2) : value);

	const stages = [
		{
			stageId: 1,
			stageKey: 'assignment',
			nextStageId: 2,
			timeStats: stats(count(10), 2 * HOUR, 4 * HOUR),
			current: current(2, 3 * HOUR, [oldest('MAAT-E2E-0010', 5 * HOUR, 1, 'Recebida')]),
			sla: null
		},
		{
			stageId: 1,
			stageKey: 'assignment',
			nextStageId: 3,
			timeStats: stats(count(4), 3 * HOUR, 5 * HOUR),
			current: current(1, 4 * HOUR, [oldest('MAAT-E2E-0011', 4 * HOUR, 1, 'Recebida')]),
			sla: null
		},
		{
			stageId: 2,
			stageKey: 'triage',
			nextStageId: null,
			timeStats: stats(count(9), DAY + 2 * HOUR, 2 * DAY),
			current: isCategory
				? current(4, DAY, [oldest('MAAT-E2E-0020', 2 * DAY, 2, 'Em triagem')])
				: current(3, DAY, [oldest('MAAT-E2E-0020', 2 * DAY, 2, 'Em triagem')]),
			sla: null
		},
		{
			stageId: 3,
			stageKey: 'mapping',
			nextStageId: null,
			timeStats: stats(count(6), 3 * DAY, 5 * DAY),
			current: isCategory
				? current(1, 6 * DAY, [oldest('MAAT-E2E-0001', 6 * DAY)])
				: current(8, 4 * DAY, [
						oldest('MAAT-E2E-0001', 6 * DAY),
						oldest('MAAT-E2E-0002', 5 * DAY),
						oldest('MAAT-E2E-0003', 4 * DAY),
						oldest('MAAT-E2E-0004', 3 * DAY)
					]),
			sla: null
		},
		{
			stageId: 4,
			stageKey: 'development',
			nextStageId: null,
			timeStats: stats(count(2), 6 * DAY, 8 * DAY),
			current: current(0, null, []),
			sla: null
		},
		{
			stageId: 5,
			stageKey: 'homologation',
			nextStageId: null,
			timeStats: stats(0, 0, 0),
			current: current(1, 2 * DAY, [oldest('MAAT-E2E-0030', 2 * DAY, 8, 'Em homologação')]),
			sla: null
		}
	];

	return {
		calculatedAt: CALCULATED_AT,
		timeBasis: 'calendar',
		filters: {
			from,
			to,
			categoryId: categoryId ? Number(categoryId) : null,
			priorityId:
				priorityId === 'unassigned' ? 'unassigned' : priorityId ? Number(priorityId) : null
		},
		filterOptions: {
			categories: [
				{ id: 1, name: 'Automação' },
				{ id: 2, name: 'Melhoria de processo' }
			],
			priorities: [
				{ id: 1, label: 'Baixa' },
				{ id: 3, label: 'Alta' }
			]
		},
		population: {
			requestCount: count(40),
			unreconstructableCount: isEmptyPeriod ? 0 : 1
		},
		stages,
		nonStageStatuses: [
			{
				statusId: 4,
				statusName: 'Pausada',
				slaMode: 'pause',
				timeStats: stats(count(3), 5 * HOUR, 9 * HOUR),
				current: current(4, 7 * HOUR, [oldest('MAAT-E2E-0040', 7 * HOUR, 4, 'Pausada')])
			},
			{
				statusId: 11,
				statusName: 'Aguardando informações',
				slaMode: 'wait',
				timeStats: stats(count(2), DAY, DAY),
				current: current(0, null, [])
			}
		],
		sla: null
	};
}

// Validação mínima de filtros, como o contrato pede (422 com mensagem legível).
function validateQuery(params: URLSearchParams): string | null {
	const from = params.get('from');
	const to = params.get('to');
	if (from && to && from > to) return 'A data inicial não pode ser posterior à data final.';
	return null;
}

// --- Servidor de mock ----------------------------------------------------

let apiServer: Server;
const reportRequests: URL[] = [];

function sendJson(response: import('node:http').ServerResponse, status: number, body: unknown) {
	response.writeHead(status, {
		...corsHeaders,
		'Content-Type': 'application/json',
		'Cache-Control': 'no-store'
	});
	response.end(JSON.stringify(body));
}

test.beforeAll(async () => {
	apiServer = createServer((request, response) => {
		if (request.method === 'OPTIONS') {
			response.writeHead(204, corsHeaders);
			response.end();
			return;
		}

		const url = new URL(request.url ?? '/', API_ORIGIN);
		const user = readUser(request);

		if (url.pathname === '/auth/me' || url.pathname === '/auth/session/touch') {
			sendJson(response, 200, sessionPayload(user));
			return;
		}

		if (url.pathname === '/reports/sla/requests') {
			reportRequests.push(url);
			const page = Number(url.searchParams.get('page'));
			const items = Array.from({ length: page === 1 ? 10 : 2 }, (_, index) => {
				const position = (page - 1) * 10 + index + 1;
				return oldest(`MAAT-E2E-${String(position).padStart(4, '0')}`, (20 - position) * DAY);
			});
			sendJson(response, 200, { items, page, pageSize: 10, total: 12, totalPages: 2 });
			return;
		}

		const isFile = url.pathname === '/reports/sla.csv' || url.pathname === '/reports/sla.xlsx';
		if (url.pathname === '/reports/sla' || isFile) {
			reportRequests.push(url);

			if (!USER_PERMISSIONS[user].some((permission) => permission.key === 'reports:read')) {
				sendJson(response, 403, { status: 'error', statusCode: 403, message: 'Sem permissão.' });
				return;
			}

			const invalid = validateQuery(url.searchParams);
			if (invalid) {
				// Mesmo formato do backend: prefixo técnico em `message`, texto puro em `fields`.
				sendJson(response, 422, {
					status: 'error',
					statusCode: 422,
					message: `Campos inválidos: from — ${invalid}`,
					fields: { from: invalid }
				});
				return;
			}

			if (isFile) {
				const extension = url.pathname.split('.').at(-1);
				response.writeHead(200, {
					...corsHeaders,
					'Content-Type': 'application/octet-stream',
					'Content-Disposition': `attachment; filename="relatorio-sla-2026-12-05.${extension}"`,
					'Cache-Control': 'private, no-store'
				});
				response.end('﻿Tipo;Linha;Modo;Concluídas\r\nEtapa;Mapeamento;;6\r\n');
				return;
			}

			sendJson(response, 200, buildReport(url.searchParams));
			return;
		}

		const body =
			url.pathname === '/notifications/unread-count'
				? { unreadCount: 0 }
				: url.pathname === '/notifications'
					? { items: [], nextCursor: null }
					: {};
		sendJson(response, 200, body);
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
	reportRequests.length = 0;
});

async function openReport(page: Page, user: MockUser, query = ''): Promise<void> {
	await page.context().addCookies([{ name: 'session_id', value: user, url: FRONTEND_ORIGIN }]);
	await page.goto(`${REPORT_PATH}${query}`);
}

function accumulationTable(page: Page) {
	return page.getByRole('table', { name: /Solicitações em andamento por etapa/ });
}

function stageTimeTable(page: Page) {
	return page.getByRole('table', { name: /Tempo por etapa das solicitações/ });
}

// Espera a hidratação antes de interagir com o formulário/botões.
async function waitForHydration(page: Page): Promise<void> {
	// Folga para a primeira compilação do servidor de dev.
	await expect(page.locator('[data-session-status="active"]')).toBeAttached({ timeout: 15_000 });
}

test.describe('RF15 — Relatório de SLA e gargalos', () => {
	test.use({ storageState: { cookies: [], origins: [] } });

	test('mostra seções, total analisado e destaca o maior acúmulo', async ({ page }) => {
		await openReport(page, 'gestor');

		await expect(page.getByRole('heading', { name: 'Relatório de SLA e gargalos' })).toBeVisible();
		const population = page.getByRole('region', { name: 'Solicitações analisadas' });
		await expect(population).toContainText('40 solicitações criadas no período analisadas');
		await expect(population).toContainText('Tempo corrido');
		await expect(page.getByText('ainda não estão disponíveis')).toHaveCount(0);

		const mappingRow = accumulationTable(page).getByRole('row', { name: /^Mapeamento/ });
		await expect(mappingRow).toContainText('Maior acúmulo');
		await expect(mappingRow.getByRole('cell').first()).toHaveText('8');
		await expect(page.getByRole('columnheader', { name: 'Mais antigas' })).toHaveCount(0);
		await expect(page.getByRole('columnheader', { name: '90% em até' })).toHaveCount(0);

		const homologationRow = stageTimeTable(page).getByRole('row', { name: /^Homologação/ });
		await expect(homologationRow.getByRole('cell')).toHaveText(['0', '—']);

		await expect(page.getByRole('link', { name: 'Relatório de SLA' })).toBeVisible();
	});

	test('o período muda os tempos, mas não o acúmulo', async ({ page }) => {
		await openReport(page, 'gestor');
		await waitForHydration(page);

		await page.getByLabel('Criadas até').fill('2025-01-31');
		await page.getByRole('button', { name: 'Aplicar' }).click();

		await expect(page).toHaveURL(/to=2025-01-31/);
		await expect(page.getByRole('list', { name: 'Filtros aplicados' })).toContainText(
			'Criadas até 31/01/2025'
		);

		await expect(stageTimeTable(page)).toHaveCount(0);
		await expect(
			page.getByRole('status').filter({ hasText: 'Nenhuma solicitação criada no período saiu' })
		).toBeVisible();

		const mappingNow = accumulationTable(page).getByRole('row', { name: /^Mapeamento/ });
		await expect(mappingNow.getByRole('cell').first()).toHaveText('8');
		await expect(mappingNow).toContainText('Maior acúmulo');
	});

	test('a categoria muda os tempos e o acúmulo', async ({ page }) => {
		await openReport(page, 'gestor');
		await waitForHydration(page);

		await page.getByLabel('Categoria').selectOption({ label: 'Melhoria de processo' });
		await page.getByRole('button', { name: 'Aplicar' }).click();

		await expect(page).toHaveURL(/categoryId=2/);

		const mappingTime = stageTimeTable(page).getByRole('row', { name: /^Mapeamento/ });
		await expect(mappingTime.getByRole('cell').first()).toHaveText('3');

		const triageNow = accumulationTable(page).getByRole('row', { name: /^Triagem/ });
		await expect(triageNow).toContainText('Maior acúmulo');
		await expect(
			accumulationTable(page)
				.getByRole('row', { name: /^Mapeamento/ })
				.getByRole('cell')
				.first()
		).toHaveText('1');
	});

	test('filtro inválido mostra a mensagem do servidor e oferece limpar', async ({ page }) => {
		await openReport(page, 'gestor', '?from=2026-11-30&to=2026-11-01');

		const alert = page.getByRole('alert').filter({ hasText: 'Filtros inválidos' });
		await expect(alert).toHaveText(/A data inicial não pode ser posterior à data final\./);
		await expect(alert).not.toContainText('Campos inválidos');
		await expect(
			page.getByLabel('Categoria').getByRole('option', { name: 'Melhoria de processo' })
		).toBeAttached();
		await expect(alert.getByRole('button', { name: 'Tentar novamente' })).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Exportar', exact: true })).toBeDisabled();

		await alert.getByRole('link', { name: 'Limpar filtros' }).click();
		await expect(page).toHaveURL(new RegExp(`${REPORT_PATH}$`));
		await expect(accumulationTable(page)).toBeVisible();
	});

	test('o número em andamento abre a lista completa paginada', async ({ page }) => {
		await openReport(page, 'gestor', '?categoryId=1&from=2026-01-01');
		await waitForHydration(page);

		const mappingRow = accumulationTable(page).getByRole('row', { name: /^Mapeamento/ });
		await mappingRow
			.getByRole('button', { name: 'Ver 8 solicitações em andamento em Mapeamento' })
			.click();

		const dialog = page.getByRole('dialog', { name: 'Em andamento: Mapeamento' });
		await expect(dialog).toContainText('12 solicitações');
		await expect(dialog.getByRole('link')).toHaveCount(10);
		await dialog.getByRole('button', { name: 'Próxima página' }).click();
		await expect(dialog.getByRole('link')).toHaveCount(2);

		const listRequest = reportRequests.find((url) => url.pathname === '/reports/sla/requests');
		expect(listRequest?.search).toBe('?stageId=3&categoryId=1&page=1&pageSize=10');

		await page.keyboard.press('Escape');
		await expect(dialog).toHaveCount(0);
	});

	test('a lista completa abre nos Status sem etapa, sem link para quem não vê a fila', async ({
		page
	}) => {
		await openReport(page, 'visualizador');
		await waitForHydration(page);

		await page.getByRole('button', { name: /em andamento em Pausada/ }).click();

		const dialog = page.getByRole('dialog', { name: 'Em andamento: Pausada' });
		await expect(dialog).toContainText('MAAT-E2E-0001');
		await expect(dialog.getByRole('link')).toHaveCount(0);
		expect(reportRequests.at(-1)?.searchParams.get('statusId')).toBe('4');
	});

	for (const [format, option] of [
		['csv', /^CSV/],
		['xlsx', /^Excel/]
	] as const) {
		test(`exporta o ${format.toUpperCase()} com os filtros aplicados`, async ({ page }) => {
			await openReport(page, 'gestor', '?categoryId=2');
			await waitForHydration(page);

			await page.getByRole('button', { name: 'Exportar', exact: true }).click();
			const dialog = page.getByRole('dialog', { name: 'Exportar relatório' });
			await expect(dialog.getByRole('radio', { name: /^CSV/ })).toBeChecked();
			await dialog.getByRole('radio', { name: option }).check();

			const downloadPromise = page.waitForEvent('download');
			await dialog.getByRole('button', { name: 'Baixar' }).click();
			const download = await downloadPromise;

			expect(download.suggestedFilename()).toBe(`relatorio-sla-2026-12-05.${format}`);
			const fileRequest = reportRequests.find((url) => url.pathname === `/reports/sla.${format}`);
			expect(fileRequest?.searchParams.get('categoryId')).toBe('2');
			await expect(dialog).toHaveCount(0);
		});
	}

	test('perfil sem reports:read é levado à tela de sem autorização', async ({ page }) => {
		await openReport(page, 'analista');

		await expect(page).toHaveURL(/\/sem-autorizacao/);
		expect(reportRequests).toHaveLength(0);
	});
});
