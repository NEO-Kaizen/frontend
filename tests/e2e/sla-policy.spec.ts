import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import {
	E2E_SLA_API_ORIGIN,
	E2E_SLA_FRONTEND_ORIGIN,
	SLA_SESSION_COOKIE,
	SlaPolicyMockApi
} from './support/sla-policy';

const mock = new SlaPolicyMockApi();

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

test('RF10 #367 — cria e ativa versão com payload atômico sem backend real', async ({
	page,
	context
}) => {
	mock.reset();
	const slaUrls: string[] = [];
	page.on('request', (request) => {
		if (request.url().includes('/sla-policy')) slaUrls.push(request.url());
	});

	await openConfiguracoes(page, context);
	const card = slaCard(page);
	await expect(card.getByRole('heading', { name: '9. Política de SLA' })).toBeVisible();
	await expect(card.locator('.summary')).toContainText(/Versão\s*1/);

	await card.getByLabel('Justificativa').fill('Ajuste E2E');
	await card.getByLabel('Triagem Crítica', { exact: true }).fill('12');
	await expect(card.getByLabel('Triagem Crítica', { exact: true })).toHaveValue('12');
	await card.getByRole('button', { name: 'Adicionar feriado' }).click();
	await card.getByLabel('Data do feriado 1').fill('2026-12-25');
	await card.getByLabel('Abrangência do feriado 1', { exact: true }).selectOption('municipal');
	await card.getByLabel('Valor da abrangência do feriado 1').fill('Cidade Fictícia');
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
	const draftRow = history(page).locator('li').filter({ hasText: 'Versão 2' });
	await expect(draftRow).toContainText('Rascunho');

	await draftRow.getByRole('button', { name: 'Ativar' }).click();
	const dialog = page.getByRole('alertdialog', { name: 'Ativar versão da política' });
	await expect(dialog).toBeVisible();
	await dialog.getByRole('button', { name: 'Confirmar ativação' }).click();

	await expect(page.getByRole('region', { name: 'Versão ativada' })).toBeVisible();
	await expect(card.locator('.summary')).toContainText(/Versão\s*2/);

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
			priorityId: number;
			targetMinutes: number;
		}[];
		calendar: { holidays: unknown[] };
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
	expect(payload.targets).toContainEqual({
		stageKey: 'triage',
		context: null,
		priorityId: 4,
		targetMinutes: 720
	});
	expect(payload.calendar.holidays).toHaveLength(1);
	expect(payload.consumptionTriggers).toContainEqual({
		stageKey: 'triage',
		thresholdPercent: 85
	});
	expect(slaUrls.length).toBeGreaterThan(0);
	expect(slaUrls.every((url) => url.startsWith(E2E_SLA_API_ORIGIN.origin))).toBe(true);
});

test('RF10 #367 — guard por sla_policy:manage mantém o card somente leitura', async ({
	page,
	context
}) => {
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

test('RF10 #367 — 404 sem versão vigente exibe erro acessível', async ({ page, context }) => {
	mock.reset({ user: 'admin', activeMissing: true });
	await openConfiguracoes(page, context);

	const card = slaCard(page);
	await expect(card.getByRole('alert')).toContainText(
		'Nenhuma versão vigente da política de SLA foi encontrada.'
	);
	await expect(card.getByRole('button', { name: 'Tentar novamente' })).toBeVisible();
});

test('RF10 #367 — validação local e erro 400 com campo vinculado', async ({ page, context }) => {
	mock.reset();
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

	mock.reset({ user: 'admin', saveError: { fields: { justification: 'Campo obrigatório.' } } });
	await justification.fill('Justificativa por teclado');
	await card.getByLabel('Triagem Crítica', { exact: true }).fill('10');
	await card.getByRole('button', { name: 'Salvar' }).click();

	await expect(card.getByRole('alert').filter({ hasText: 'Campo obrigatório.' })).toBeVisible();
	await expect(justification).toHaveAttribute('aria-invalid', 'true');
	expect(await justification.getAttribute('aria-describedby')).toBeTruthy();
});

test('RF10 #367 — 409 na ativação mostra mensagem amigável no diálogo', async ({
	page,
	context
}) => {
	mock.reset({
		user: 'admin',
		initialDraft: true,
		activationError: { code: 'sla_policy_version_already_active' }
	});
	await openConfiguracoes(page, context);

	const draftRow = history(page).locator('li').filter({ hasText: 'Versão 2' });
	await draftRow.getByRole('button', { name: 'Ativar' }).click();
	const dialog = page.getByRole('alertdialog', { name: 'Ativar versão da política' });
	await expect(dialog).toBeVisible();
	await dialog.getByRole('button', { name: 'Confirmar ativação' }).click();

	await expect(dialog.getByText('Essa versão já está vigente.')).toBeVisible();
	await expect(dialog).toBeVisible();
});
