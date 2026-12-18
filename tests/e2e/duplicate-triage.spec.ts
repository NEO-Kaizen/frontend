import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';
import {
	DUPLICATE_SESSION_COOKIE,
	DuplicateTriageMockApi,
	E2E_DUPLICATE_API_ORIGIN,
	E2E_DUPLICATE_FRONTEND_ORIGIN,
	E2E_SESSION_VALUE,
	MAPPING_PROTOCOL,
	TRIAGE_PROTOCOL
} from './support/duplicate-triage';

const mock = new DuplicateTriageMockApi();

async function openAuthenticated(page: Page, context: BrowserContext, path: string): Promise<void> {
	await context.addCookies([
		{
			name: DUPLICATE_SESSION_COOKIE,
			value: E2E_SESSION_VALUE,
			url: E2E_DUPLICATE_FRONTEND_ORIGIN
		}
	]);
	await page.goto(path);
	await parkPointerAwayFromSidebar(page);
}

// A sidebar fixa expande por hover; em página nova o ponteiro começa em (0,0),
// sobre ela, e pode cobrir ações à esquerda do conteúdo.
async function parkPointerAwayFromSidebar(page: Page): Promise<void> {
	await page.mouse.move(1000, 600);
	await expect
		.poll(() =>
			page.locator('#app-sidebar').evaluate((element) => element.getBoundingClientRect().width)
		)
		.toBeLessThan(100);
}

async function selectOption(page: Page, label: string, option: string): Promise<void> {
	const combobox = page.getByRole('combobox', { name: label, exact: true });
	await combobox.click();
	const listboxId = await combobox.getAttribute('aria-controls');
	if (!listboxId) throw new Error(`Combobox sem listbox: ${label}`);
	await page
		.locator(`[id="${listboxId}"]`)
		.getByRole('option', { name: option, exact: true })
		.click();
}

// O primeiro clique pode ocorrer antes da hidratação do SvelteKit; repetir o
// clique até o alvo aparecer evita depender de tempo fixo. Se o alvo já abriu,
// não clica de novo (o gatilho pode ficar oculto/substituído pelo editor).
async function clickUntilVisible(trigger: Locator, target: Locator): Promise<void> {
	await expect(async () => {
		if (await target.isVisible().catch(() => false)) return;
		await trigger.click({ timeout: 1000 });
		await expect(target).toBeVisible({ timeout: 2000 });
	}).toPass({ timeout: 20_000 });
}

async function openTriage(page: Page): Promise<void> {
	await clickUntilVisible(
		page.getByRole('tab', { name: 'Triagem', exact: true }),
		page.getByRole('heading', { name: 'AVALIAÇÃO DA TRIAGEM' })
	);
	await expect(page.getByRole('combobox', { name: 'Aderente ao Escopo?' })).toBeEnabled();
}

async function fillTriage(
	page: Page,
	exitLabel: string,
	justification = 'Justificativa interna sigilosa da triagem.'
): Promise<void> {
	await selectOption(page, 'Aderente ao Escopo?', 'Sim');
	await selectOption(page, 'Mudar a Categoria?', 'Não');
	await page.getByPlaceholder('Descreva a complexidade preliminar').fill('Baixa');
	await page.getByPlaceholder('Descreva os riscos percebidos').fill('Baixo');
	await page
		.getByPlaceholder('Informe o resultado')
		.fill('Demanda já atendida por outra solicitação.');
	await page.getByPlaceholder('Informe a justificativa da conclusão').fill(justification);
	await selectOption(page, 'Status de Saída', exitLabel);
}

async function renameDuplicateInConfig(page: Page, newName: string): Promise<void> {
	const card = page.locator('.status-full');
	const row = card.locator('tr', { hasText: 'Duplicada' });
	const input = card.getByRole('textbox', { name: 'Nome do status' });
	await clickUntilVisible(row.getByRole('button', { name: 'Editar nome de Duplicada' }), input);
	await input.fill(newName);
	await input.press('Enter');

	const saved = page.waitForResponse(
		(response) =>
			response.url().endsWith('/portal-config/statuses') &&
			response.request().method() === 'PATCH' &&
			response.status() === 200
	);
	await card.getByRole('button', { name: 'Salvar' }).click();
	await saved;
	await expect(page.getByText('Alterações salvas com sucesso.')).toBeVisible();
}

test.describe('#418 — Triagem oferece e conclui com Duplicada (19)', () => {
	test.beforeAll(async () => {
		await mock.start();
	});

	test.afterAll(async () => {
		await mock.stop();
	});

	test.beforeEach(() => {
		mock.reset();
	});

	test('oferece Duplicada, salva/retoma rascunho, envia 19 e reflete no detalhe, fila e acompanhamento', async ({
		page,
		context
	}) => {
		const catalogResponse = await context.request.get(
			`${E2E_DUPLICATE_API_ORIGIN.origin}/portal-config`
		);
		expect(catalogResponse.status()).toBe(200);
		const catalog = (await catalogResponse.json()) as {
			statuses: Array<Record<string, unknown>>;
		};
		expect(catalog.statuses.find((status) => status.id === 19)).toMatchObject({
			name: 'Duplicada',
			isTerminal: true,
			isPublic: false,
			isCore: false,
			isRestricted: false,
			triageMode: 'conclusion_only',
			mappingMode: 'none',
			isDuplicateCorpusEligible: false,
			isActive: true
		});

		await openAuthenticated(page, context, `/fila/${TRIAGE_PROTOCOL}`);
		await openTriage(page);

		await page.getByRole('combobox', { name: 'Status de Saída', exact: true }).click();
		await expect(page.getByRole('option', { name: 'Duplicada', exact: true })).toBeVisible();
		await page.getByRole('option', { name: 'Duplicada', exact: true }).click();

		await fillTriage(page, 'Duplicada');
		await expect
			.poll(() =>
				page.evaluate(
					(protocol) => sessionStorage.getItem(`maat:triage:${protocol.toLowerCase()}:draft`) ?? '',
					TRIAGE_PROTOCOL
				)
			)
			.toContain('"exitStatus":19');

		await page.reload();
		await openTriage(page);
		await expect(page.getByRole('combobox', { name: 'Status de Saída' })).toHaveValue('Duplicada');
		await expect(page.getByPlaceholder('Informe o resultado')).toHaveValue(
			'Demanda já atendida por outra solicitação.'
		);

		await page.getByRole('button', { name: 'Finalizar Triagem' }).click();
		await expect(page.getByText('Deseja finalizar a triagem?')).toBeVisible();

		const posted = page.waitForResponse(
			(response) =>
				response.url().endsWith(`/requests/${TRIAGE_PROTOCOL}/triage`) &&
				response.request().method() === 'POST'
		);
		await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
		await posted;

		const triagePost = mock.requestsLog.find(
			(entry) => entry.method === 'POST' && entry.path === `/requests/${TRIAGE_PROTOCOL}/triage`
		);
		expect(triagePost?.body).toMatchObject({ exitStatus: 19 });
		expect(triagePost?.body).not.toHaveProperty('lastTechnicalMessage');

		await expect(page.locator('.status-badge')).toContainText('DUPLICADA');

		await page.goto('/fila');
		await expect(page.getByRole('heading', { name: 'Fila Centralizada' })).toBeVisible();
		await expect(page.locator('tr', { hasText: TRIAGE_PROTOCOL })).toContainText('Duplicada');

		await page.goto(`/acompanhar/${TRIAGE_PROTOCOL}`);
		await expect(page.getByText('Em triagem', { exact: true }).first()).toBeVisible();
		await expect(page.locator('main')).not.toContainText('Cancelado');
		await expect(page.locator('main')).not.toContainText(
			'Justificativa interna sigilosa da triagem.'
		);
	});

	test('renomear o 19 no catálogo muda o rótulo da opção e o veredito no detalhe/fila', async ({
		page,
		context
	}) => {
		await openAuthenticated(page, context, '/configuracoes');
		await expect(page.getByRole('heading', { name: '7. Status' })).toBeVisible();
		await renameDuplicateInConfig(page, 'Demanda repetida');

		await page.goto(`/fila/${TRIAGE_PROTOCOL}`);
		await openTriage(page);
		await page.getByRole('combobox', { name: 'Status de Saída', exact: true }).click();
		await expect(page.getByRole('option', { name: 'Demanda repetida', exact: true })).toBeVisible();
		await expect(page.getByRole('option', { name: 'Duplicada', exact: true })).toHaveCount(0);
		await page.getByRole('option', { name: 'Demanda repetida', exact: true }).click();

		await fillTriage(page, 'Demanda repetida');
		await page.getByRole('button', { name: 'Finalizar Triagem' }).click();
		await page.getByRole('button', { name: 'Confirmar', exact: true }).click();

		await expect(page.locator('.status-badge')).toContainText('DEMANDA REPETIDA');

		await page.goto('/fila');
		await expect(page.locator('tr', { hasText: TRIAGE_PROTOCOL })).toContainText(
			'Demanda repetida'
		);

		await page.goto(`/acompanhar/${TRIAGE_PROTOCOL}`);
		await expect(page.getByText('Em triagem', { exact: true }).first()).toBeVisible();
		await expect(page.locator('main')).not.toContainText(
			'Justificativa interna sigilosa da triagem.'
		);
	});

	test('desativar o 19 no catálogo remove a opção da Triagem sem erro', async ({
		page,
		context
	}) => {
		await openAuthenticated(page, context, '/configuracoes');
		const card = page.locator('.status-full');
		await expect(page.getByRole('heading', { name: '7. Status' })).toBeVisible();

		await expect(async () => {
			const row = card.locator('tr', { hasText: 'Duplicada' });
			if ((await row.count()) > 0) {
				await row.getByRole('button', { name: 'Inativar status' }).click();
			}
			await expect(row).toHaveCount(0, { timeout: 1000 });
		}).toPass({ timeout: 15_000 });

		const saved = page.waitForResponse(
			(response) =>
				response.url().endsWith('/portal-config/statuses') &&
				response.request().method() === 'PATCH' &&
				response.status() === 200
		);
		await card.getByRole('button', { name: 'Salvar' }).click();
		await saved;
		await expect(page.getByText('Alterações salvas com sucesso.')).toBeVisible();

		await page.goto(`/fila/${TRIAGE_PROTOCOL}`);
		await openTriage(page);
		await page.getByRole('combobox', { name: 'Status de Saída', exact: true }).click();
		await expect(page.getByRole('option', { name: 'Duplicada', exact: true })).toHaveCount(0);
		await expect(page.getByRole('option', { name: 'Concluído', exact: true })).toBeVisible();
	});

	test('Mapeamento não oferece Duplicada como conclusão', async ({ page, context }) => {
		await openAuthenticated(page, context, `/fila/${MAPPING_PROTOCOL}`);
		await clickUntilVisible(
			page.getByRole('tab', { name: 'Mapeamento', exact: true }),
			page.getByRole('combobox', { name: 'Status de destino', exact: true })
		);

		const destination = page.getByRole('combobox', { name: 'Status de destino', exact: true });
		await expect(destination).toBeVisible();
		await destination.click();
		await expect(page.getByRole('option', { name: 'Duplicada', exact: true })).toHaveCount(0);
		await expect(page.getByRole('option', { name: 'Concluído', exact: true })).toBeVisible();
	});
});
