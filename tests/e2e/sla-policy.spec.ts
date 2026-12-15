import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import type { SlaPriorityId } from '../../src/lib/types/sla-policy';
import {
	E2E_SLA_API_ORIGIN,
	E2E_SLA_FRONTEND_ORIGIN,
	SLA_SESSION_COOKIE,
	SlaPolicyMockApi
} from './support/sla-policy';

const mock = new SlaPolicyMockApi();

test.describe('RF10 #367 — Política de SLA', () => {
	test.beforeAll(async () => {
		await mock.start();
	});

	test.afterAll(async () => {
		await mock.stop();
	});

	test.beforeEach(() => {
		mock.reset();
	});

	async function openConfiguracoes(page: Page, context: BrowserContext): Promise<void> {
		await context.addCookies([
			{ name: SLA_SESSION_COOKIE, value: 'e2e-sla-session', url: E2E_SLA_FRONTEND_ORIGIN }
		]);
		await page.goto('/configuracoes');
	}

	function slaCard(page: Page) {
		return page.locator('.sla-full');
	}

	function history(page: Page) {
		return page.getByRole('region', { name: 'Histórico de versões da política de SLA' });
	}

	test('cria e ativa versão com payload atômico sem backend real', async ({ page, context }) => {
		const slaUrls: string[] = [];
		page.on('request', (request) => {
			if (request.url().includes('/sla-policy')) slaUrls.push(request.url());
		});

		await openConfiguracoes(page, context);
		const card = slaCard(page);
		await expect(card.getByRole('heading', { name: '9. Política de SLA' })).toBeVisible();
		await expect(card.locator('.version-badge')).toContainText(/Versão\s*1/);

		await card.getByLabel('Justificativa').fill('Ajuste E2E');
		await card.getByLabel('Triagem Crítica', { exact: true }).fill('12');
		await expect(card.getByLabel('Triagem Crítica', { exact: true })).toHaveValue('12');
		// Lista de fusos vem de GET /sla-policy/timezones (servidor mock do E2E).
		await card.getByLabel('Fuso horário', { exact: true }).click();
		await card.getByRole('option', { name: 'America/Manaus' }).click();
		await card.getByRole('button', { name: 'Adicionar feriado' }).click();
		await card.getByLabel('Data do feriado 1').fill('2026-12-25');
		await card.getByLabel('Nome do feriado 1').fill('Aniversário fictício da cidade');
		await card.getByLabel('Abrangência do feriado 1', { exact: true }).selectOption('state');
		await card.getByLabel('Valor da abrangência do feriado 1').selectOption('SP');
		await card.getByLabel('Descrição do feriado 1').fill('Feriado fictício');
		await card.getByLabel('Limiar da etapa Triagem').first().fill('85');

		const saved = page.waitForResponse(
			(response) =>
				response.url().includes('/sla-policy/versions') &&
				response.request().method() === 'POST' &&
				response.status() === 201
		);
		await card.getByRole('button', { name: 'Salvar' }).click();
		await saved;

		await expect(card.getByText('Versão criada como rascunho.')).toBeVisible();
		await card.getByRole('tab', { name: /Histórico/ }).click();
		const draftRow = history(page).locator('li').filter({ hasText: 'Versão 2' });
		await expect(draftRow).toContainText('Rascunho');

		await draftRow.getByRole('button', { name: 'Ativar' }).click();
		const dialog = page.getByRole('alertdialog', { name: 'Ativar versão da política' });
		await expect(dialog).toBeVisible();
		await dialog.getByRole('button', { name: 'Confirmar ativação' }).click();

		await expect(page.getByRole('region', { name: 'Versão ativada' })).toBeVisible();
		await expect(card.locator('.version-badge')).toContainText(/Versão\s*2/);

		const post = mock.requests.find(
			(request) => request.method === 'POST' && request.path === '/sla-policy/versions'
		);
		expect(post).toBeDefined();
		const payload = post?.body as {
			justification: string;
			stages: unknown[];
			targets: {
				stageKey: string;
				context: string | null;
				priorityId: SlaPriorityId;
				targetMinutes: number;
			}[];
			development: { defaultHours: number; minHours: number; maxHours: number };
			calendar: {
				timezone: string;
				intervals: unknown[];
				holidays: {
					date: string;
					name: string;
					scope: string;
					scopeValue: string | null;
					description: string | null;
				}[];
			};
			consumptionTriggers: { stageKey: string; thresholdPercent: number }[];
		};
		expect(Object.keys(payload).sort()).toEqual([
			'calendar',
			'consumptionTriggers',
			'development',
			'justification',
			'stages',
			'targets'
		]);
		expect(payload.justification).toBe('Ajuste E2E');
		expect(payload.stages).toHaveLength(5);
		expect(payload.targets).toHaveLength(20);
		expect(payload.targets).toContainEqual({
			stageKey: 'triage',
			context: null,
			priorityId: 4,
			targetMinutes: 720
		});
		expect(payload.development).toEqual({ defaultHours: 40, minHours: 4, maxHours: 160 });
		expect(payload.calendar.timezone).toBe('America/Manaus');
		expect(payload.calendar.intervals).toHaveLength(10);
		expect(payload.calendar.holidays).toHaveLength(1);
		expect(payload.calendar.holidays[0]).toMatchObject({
			date: '2026-12-25',
			name: 'Aniversário fictício da cidade',
			scope: 'state',
			scopeValue: 'SP',
			description: 'Feriado fictício'
		});
		expect(payload.consumptionTriggers).toHaveLength(15);
		expect(payload.consumptionTriggers).toContainEqual({
			stageKey: 'triage',
			thresholdPercent: 85
		});

		// page.on('request') não vê os fetches do +page.server.ts: a prova do SSR
		// está no próprio servidor mock.
		expect(
			mock.requests.some((request) => request.method === 'GET' && request.path === '/auth/me')
		).toBe(true);
		expect(
			mock.requests.some((request) => request.method === 'GET' && request.path === '/sla-policy')
		).toBe(true);
		expect(
			mock.requests.some(
				(request) => request.method === 'GET' && request.path === '/sla-policy/timezones'
			)
		).toBe(true);
		expect(slaUrls.length).toBeGreaterThan(0);
		expect(slaUrls.every((url) => url.startsWith(E2E_SLA_API_ORIGIN.origin))).toBe(true);
	});

	test('reativa versão substituída com justificativa registrada (backend#344)', async ({
		page,
		context
	}) => {
		await openConfiguracoes(page, context);
		const card = slaCard(page);

		// Cria e ativa a v2: a v1 vigente vira substituída.
		await card.getByLabel('Justificativa').fill('Versão dois E2E');
		const saved = page.waitForResponse(
			(response) =>
				response.url().includes('/sla-policy/versions') &&
				response.request().method() === 'POST' &&
				response.status() === 201
		);
		await card.getByRole('button', { name: 'Salvar' }).click();
		await saved;
		await card.getByRole('tab', { name: /Histórico/ }).click();
		const draftRow = history(page).locator('li').filter({ hasText: 'Versão 2' });
		await draftRow.getByRole('button', { name: 'Ativar' }).click();
		const activateDialog = page.getByRole('alertdialog', { name: 'Ativar versão da política' });
		await activateDialog.getByRole('button', { name: 'Confirmar ativação' }).click();
		await expect(card.locator('.version-badge')).toContainText(/Versão\s*2/);

		// Reativa a v1 (substituída): justificativa é obrigatória e vai no body.
		await card.getByRole('tab', { name: /Histórico/ }).click();
		const supersededRow = history(page).locator('li').filter({ hasText: 'Versão 1' });
		await expect(supersededRow).toContainText('Substituída');
		await supersededRow.getByRole('button', { name: 'Reativar' }).click();
		const reactivateDialog = page.getByRole('alertdialog', {
			name: 'Reativar versão da política'
		});
		await expect(reactivateDialog).toBeVisible();
		const confirmReactivation = reactivateDialog.getByRole('button', {
			name: 'Confirmar reativação'
		});
		await expect(confirmReactivation).toBeDisabled();
		await reactivateDialog.getByLabel(/Justificativa da reativação/).fill('  Regressão fictícia  ');
		await expect(confirmReactivation).toBeEnabled();
		await confirmReactivation.click();

		await expect(page.getByRole('region', { name: 'Versão reativada' })).toBeVisible();
		await expect(card.locator('.version-badge')).toContainText(/Versão\s*1/);

		const reactivation = mock.requests.find(
			(request) => request.method === 'POST' && request.path === '/sla-policy/versions/1/activate'
		);
		expect(reactivation?.body).toEqual({ justification: 'Regressão fictícia' });
	});

	test('guard por sla_policy:manage mantém o card somente leitura', async ({ page, context }) => {
		mock.reset({ user: 'reader' });
		await openConfiguracoes(page, context);

		const card = slaCard(page);
		await expect(card.getByRole('heading', { name: '9. Política de SLA' })).toBeVisible();
		await expect(card.getByText('Somente leitura.')).toBeVisible();
		await expect(card.getByLabel('Justificativa')).toBeDisabled();
		await expect(card.getByRole('button', { name: 'Salvar' })).toBeDisabled();
		expect(
			mock.requests.some(
				(request) => request.method === 'POST' && request.path.startsWith('/sla-policy')
			)
		).toBe(false);
	});

	test('404 sem versão vigente exibe erro acessível', async ({ page, context }) => {
		mock.reset({ user: 'admin', activeMissing: true });
		await openConfiguracoes(page, context);

		const card = slaCard(page);
		await expect(card.getByRole('alert')).toContainText(
			'Nenhuma versão vigente da política de SLA foi encontrada.'
		);
		await expect(card.getByRole('button', { name: 'Tentar novamente' })).toBeVisible();
	});

	test('validação local bloqueia o salvamento', async ({ page, context }) => {
		await openConfiguracoes(page, context);

		const card = slaCard(page);
		const justification = card.getByLabel('Justificativa');
		await expect(card.getByLabel('Distribuição para triagem Baixa')).toBeVisible();

		await justification.focus();
		await page.keyboard.type('Justificativa por teclado');
		await expect(justification).toHaveValue('Justificativa por teclado');
		await justification.fill('');
		await expect(card.getByText('Informe uma justificativa para a nova versão.')).toBeVisible();
		await expect(card.getByRole('button', { name: 'Salvar' })).toBeDisabled();
		expect(
			mock.requests.some(
				(request) => request.method === 'POST' && request.path.startsWith('/sla-policy')
			)
		).toBe(false);
	});

	test('erro 400 de justificativa é vinculado ao campo', async ({ page, context }) => {
		mock.reset({
			user: 'admin',
			saveError: { fields: { justification: 'Campo obrigatório.' } }
		});
		await openConfiguracoes(page, context);

		const card = slaCard(page);
		const justification = card.getByLabel('Justificativa');
		await justification.fill('Justificativa por teclado');
		await card.getByLabel('Triagem Crítica', { exact: true }).fill('10');
		await card.getByRole('button', { name: 'Salvar' }).click();

		await expect(card.getByRole('alert').filter({ hasText: 'Campo obrigatório.' })).toBeVisible();
		await expect(justification).toHaveAttribute('aria-invalid', 'true');
		expect(await justification.getAttribute('aria-describedby')).toBeTruthy();
	});

	test('erro 400 de meta é vinculado à matriz', async ({ page, context }) => {
		mock.reset({
			user: 'admin',
			saveError: { fields: { 'targets[0].targetMinutes': 'Meta inválida.' } }
		});
		await openConfiguracoes(page, context);

		const card = slaCard(page);
		await card.getByLabel('Justificativa').fill('Ajuste E2E');
		await card.getByLabel('Triagem Crítica', { exact: true }).fill('10');
		await card.getByRole('button', { name: 'Salvar' }).click();

		const fieldError = card.getByRole('alert').filter({ hasText: 'Meta inválida.' });
		await expect(fieldError).toBeVisible();
		const errorId = await fieldError.getAttribute('id');
		expect(errorId).toBeTruthy();
		expect(await card.locator('table.matrix').getAttribute('aria-describedby')).toContain(errorId);
		await expect(card.getByLabel('Triagem Crítica', { exact: true })).toHaveAttribute(
			'aria-invalid',
			'true'
		);
	});

	test('409 na ativação mostra mensagem amigável no diálogo', async ({ page, context }) => {
		mock.reset({
			user: 'admin',
			initialDraft: true,
			activationError: { code: 'sla_policy_version_already_active' }
		});
		await openConfiguracoes(page, context);

		await slaCard(page)
			.getByRole('tab', { name: /Histórico/ })
			.click();
		const draftRow = history(page).locator('li').filter({ hasText: 'Versão 2' });
		await draftRow.getByRole('button', { name: 'Ativar' }).click();
		const dialog = page.getByRole('alertdialog', { name: 'Ativar versão da política' });
		await expect(dialog).toBeVisible();
		await dialog.getByRole('button', { name: 'Confirmar ativação' }).click();

		await expect(dialog.getByText('Essa versão já está vigente.')).toBeVisible();
		await expect(dialog).toBeVisible();
	});
});
