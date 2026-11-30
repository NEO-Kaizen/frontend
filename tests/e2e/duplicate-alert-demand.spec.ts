import { expect, test, type Page } from '@playwright/test';
import {
	DUPLICATE_CHECK_PATH,
	DUPLICATE_CHECK_ROUTE,
	DUPLICATE_DEMAND,
	DUPLICATE_ITEM_KEYS,
	DUPLICATE_RESPONSES,
	mockDuplicateCheckResponse,
	mockDuplicateRoutes
} from './support/duplicates';

const SOLICITATION_PATH = '/solicitacao';

async function fillIdentification(page: Page): Promise<void> {
	await page.getByLabel('Nome completo').fill('Ana Souza');
	await page.getByLabel('E-mail corporativo').fill('ana.souza@example.com');
	await page.getByLabel('Área do solicitante').fill('Financeiro');
	await page.getByLabel('Gestor responsável').fill('Carlos Lima');
}

async function fillDemand(page: Page): Promise<void> {
	await page.getByLabel('Título resumido da solicitação').fill('Automatizar conciliação bancária');
	await page.getByLabel('Nome do processo atual').fill('Conciliação bancária mensal');
	await page.getByLabel('Tipo de solicitação').selectOption('Automação');
	await page.getByLabel('Categoria', { exact: true }).selectOption('Automação');
	await page
		.getByLabel('Descrição da necessidade')
		.fill('Conferência manual de extratos e lançamentos.');
	await page
		.getByLabel('Problema ou oportunidade identificada')
		.fill('Retrabalho e risco de divergência no fechamento.');
	await page
		.getByLabel('Justificativa da solicitação')
		.fill('Reduzir esforço manual do time financeiro.');
	await page
		.getByLabel('Resultado esperado')
		.fill('Conciliação automática com trilha de conferência.');
}

function futureDate(): string {
	const date = new Date();
	date.setDate(date.getDate() + 30);
	return date.toISOString().slice(0, 10);
}

async function fillOperational(page: Page): Promise<void> {
	await page
		.getByLabel('Descrição resumida do processo atual')
		.fill('Conferência de extratos bancários.');
	await page
		.getByLabel('Principais etapas do processo')
		.fill('Baixar extratos, conferir lançamentos e registrar divergências.');
	await page.getByLabel('Sistemas utilizados').fill('SAP e Excel');
	await page.getByLabel('Frequência de execução').selectOption('Mensal');
	await page.getByLabel('Volumetria aproximada').fill('500 transações/mês');
	await page.getByLabel('Quantidade de pessoas envolvidas').fill('2');
	await page.getByLabel('Tempo médio de execução').fill('2 horas');
	await page.getByLabel('Esforço mensal estimado (horas)').fill('8');
	await page.getByLabel('Existência de controles manuais').selectOption('Não');
	await page.getByLabel('Principais riscos').fill('Erros de conciliação e atrasos no fechamento.');
	await page.getByLabel('Impacto no cliente').fill('Divergências em cobranças.');
	await page.getByLabel('Impacto operacional').selectOption('Médio');
	await page.getByLabel('Criticidade percebida pelo solicitante').selectOption('Média');
	await page.getByLabel('Prazo desejado').fill(futureDate());
}

async function openDemandStep(page: Page): Promise<void> {
	await page.goto(SOLICITATION_PATH);
	// O primeiro teste compila a rota em modo dev; aguardar a hidratação evita
	// que o clique em "Avançar" caia antes dos handlers do Svelte.
	await page.waitForLoadState('networkidle');
	await fillIdentification(page);
	await page.getByRole('button', { name: 'Avançar' }).click();
	await expect(page.getByRole('heading', { name: 'Identificação da Demanda' })).toBeVisible();
	await fillDemand(page);
}

function nextButton(page: Page) {
	return page.getByRole('button', { name: 'Avançar' });
}

function checkRequests(page: Page): string[] {
	const urls: string[] = [];
	page.on('request', (request) => {
		if (request.method() === 'POST' && request.url().endsWith(DUPLICATE_CHECK_PATH)) {
			urls.push(request.url());
		}
	});
	return urls;
}

function activeElementBelongsToDialog(page: Page): Promise<boolean> {
	return page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null);
}

test.describe('RF16 — Alerta de duplicidade na aba de Demanda', () => {
	test('alta abre modal bloqueante, com até 3 itens, revisão e criação mesmo assim', async ({
		page
	}) => {
		const requests = checkRequests(page);
		await mockDuplicateRoutes(page, { check: 'high' });
		await openDemandStep(page);

		await nextButton(page).click();

		const dialog = page.getByRole('dialog', { name: 'Possível duplicidade' });
		await expect(dialog).toBeVisible();
		await expect(dialog.getByRole('heading', { name: 'Possível duplicidade' })).toBeVisible();
		await expect(dialog.getByRole('list')).toHaveAttribute('role', 'list');
		await expect(dialog.locator('ul > li')).toHaveCount(3);
		const describedBy = await dialog.getAttribute('aria-describedby');
		expect(describedBy).toBeTruthy();
		await expect(page.locator(`[id="${describedBy}"]`)).toContainText(
			'Revise os itens antes de continuar.'
		);
		const reviewButton = dialog.getByRole('button', { name: 'Revisar minha solicitação' });
		await expect(reviewButton).toBeVisible();
		await expect(dialog.getByRole('button', { name: 'Criar mesmo assim' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Identificação da Demanda' })).toBeVisible();
		expect(requests).toHaveLength(1);
		await expect(reviewButton).toBeFocused();

		for (const item of DUPLICATE_RESPONSES.high.items) {
			await expect(dialog).toContainText(item.title);
			await expect(dialog).toContainText(item.summary);
			await expect(dialog).toContainText(item.category);
			await expect(dialog).toContainText(item.status);
			await expect(dialog).toContainText(item.period);
		}

		await page.keyboard.press('Shift+Tab');
		expect(await activeElementBelongsToDialog(page)).toBe(true);

		for (let index = 0; index < 6; index += 1) {
			await page.keyboard.press('Tab');
			expect(await activeElementBelongsToDialog(page)).toBe(true);
		}

		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
		await expect(nextButton(page)).toBeFocused();
		await expect(page.getByRole('heading', { name: 'Identificação da Demanda' })).toBeVisible();

		await nextButton(page).click();
		await expect(dialog).toBeVisible();
		await reviewButton.click();
		await expect(dialog).toBeHidden();
		await expect(nextButton(page)).toBeFocused();
		await expect(page.getByRole('heading', { name: 'Identificação da Demanda' })).toBeVisible();
		expect(requests).toHaveLength(1);

		await nextButton(page).click();
		await expect(dialog).toBeVisible();
		await dialog.getByRole('button', { name: 'Criar mesmo assim' }).click();
		await expect(dialog).toBeHidden();
		await expect(nextButton(page)).toBeFocused();
		await expect(page.getByRole('heading', { name: 'Informações Operacionais' })).toBeVisible();
		expect(requests).toHaveLength(1);
	});

	test('alta não expõe Protocolo, score, total nem o publicId dos itens', async ({ page }) => {
		await mockDuplicateRoutes(page, { check: 'high' });
		await openDemandStep(page);

		await nextButton(page).click();

		const dialog = page.getByRole('dialog', { name: 'Possível duplicidade' });
		await expect(dialog).toBeVisible();
		await expect(dialog).not.toContainText('Protocolo');
		await expect(dialog).not.toContainText('Score');
		await expect(dialog).not.toContainText('Total');
		for (const item of DUPLICATE_RESPONSES.high.items) {
			await expect(dialog).not.toContainText(item.publicId);
		}
	});

	test('alta limita a três itens mesmo com mais candidatos', async ({ page }) => {
		const extraItem = {
			...DUPLICATE_RESPONSES.medium.items[3],
			publicId: 'extra-high-item'
		};

		await mockDuplicateCheckResponse(page, {
			confidence: 'high',
			items: [...DUPLICATE_RESPONSES.high.items, extraItem]
		});
		await openDemandStep(page);
		await nextButton(page).click();

		const dialog = page.getByRole('dialog', { name: 'Possível duplicidade' });
		await expect(dialog).toBeVisible();
		await expect(dialog.locator('ul > li')).toHaveCount(3);
		await expect(dialog).not.toContainText(extraItem.title);
	});

	test('serviço entrega somente a allowlist pública no alerta', async ({ page }) => {
		const itemWithInternals = {
			publicId: 'public-1',
			title: 'Título público',
			summary: 'Resumo público',
			category: 'Automação',
			status: 'Em andamento',
			period: '2026-Q4',
			protocol: 'MAAT-SECRETO',
			score: 0.99,
			requesterEmail: 'terceiro@example.com'
		};

		await mockDuplicateCheckResponse(page, {
			confidence: 'high',
			items: [itemWithInternals]
		});
		await page.goto('/');

		const result = await page.evaluate(async (demand) => {
			const loadModule = (path: string) => import(path);
			const service = (await loadModule(
				'/src/lib/services/duplicate.service.ts'
			)) as typeof import('../../src/lib/services/duplicate.service');

			return service.checkDemandDuplicates(demand);
		}, DUPLICATE_DEMAND);

		if (result.action !== 'block') {
			throw new Error(`Esperava block, recebeu ${result.action}`);
		}

		expect(result.items).toHaveLength(1);
		const [item] = result.items;
		if (!item) throw new Error('Esperava um item público.');
		expect(Object.keys(item).sort()).toEqual([...DUPLICATE_ITEM_KEYS].sort());
	});

	test('média mostra Características em comum na Demanda, anuncia e libera o avanço', async ({
		page
	}) => {
		const requests = checkRequests(page);
		await mockDuplicateRoutes(page, { check: 'medium' });
		await openDemandStep(page);

		await nextButton(page).click();

		const alert = page.getByRole('region', { name: 'Características em comum' });
		const announcement = page.locator('.duplicate-announcement');
		// O alerta médio é inline na Demanda: o primeiro "Avançar" revela o
		// bloco e mantém o contexto da aba. O próximo clique libera o avanço.
		await expect(alert).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Identificação da Demanda' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Informações Operacionais' })).toBeHidden();
		await expect(alert).toContainText('clique em Avançar novamente');
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(page.getByRole('heading', { name: 'Características em comum' })).toBeVisible();
		await expect(alert.locator('ul > li')).toHaveCount(4);
		await expect(announcement).toHaveText(
			'Encontramos 4 solicitações com características em comum.'
		);
		await expect(announcement).toHaveAttribute('role', 'status');
		await expect(announcement).toHaveAttribute('aria-live', 'polite');
		await expect(announcement).toHaveAttribute('aria-atomic', 'true');
		await expect(announcement).toHaveClass(/sr-only/);
		expect(requests).toHaveLength(1);

		const [firstItem] = DUPLICATE_RESPONSES.medium.items;
		await expect(alert).toContainText(firstItem.title);
		await expect(alert).toContainText(firstItem.summary);
		await expect(alert).toContainText(firstItem.category);
		await expect(alert).toContainText(firstItem.status);
		await expect(alert).toContainText(firstItem.period);

		const storedDraft = await page.evaluate(() =>
			localStorage.getItem('maat:solicitation-form:draft')
		);
		expect(storedDraft).not.toBeNull();
		expect(storedDraft).not.toContain('confidence');
		expect(storedDraft).not.toContain('Características em comum');

		await nextButton(page).click();
		await expect(page.getByRole('heading', { name: 'Informações Operacionais' })).toBeVisible();
		await expect(alert).toBeHidden();
		expect(requests).toHaveLength(1);

		await fillOperational(page);
		await nextButton(page).click();
		await expect(
			page.getByRole('heading', { name: 'Informações Complementares e Anexos' })
		).toBeVisible();
		await expect(alert).toBeHidden();

		await page.getByRole('button', { name: /Etapa 1: Identificação/ }).click();
		await expect(alert).toBeHidden();
		await expect(announcement).toHaveText('');

		await page.getByRole('button', { name: /Etapa 2: Demanda/ }).click();
		await expect(page.getByRole('heading', { name: 'Identificação da Demanda' })).toBeVisible();
		await expect(alert).toBeVisible();
		await expect(announcement).toHaveText(
			'Encontramos 4 solicitações com características em comum.'
		);

		await nextButton(page).click();
		await expect(page.getByRole('heading', { name: 'Informações Operacionais' })).toBeVisible();
		await expect(alert).toBeHidden();
		expect(requests).toHaveLength(1);
	});

	test('nenhuma resposta não renderiza o bloco e permite continuar', async ({ page }) => {
		const requests = checkRequests(page);
		await mockDuplicateRoutes(page, { check: 'none' });
		await openDemandStep(page);

		await nextButton(page).click();

		await expect(page.getByRole('heading', { name: 'Informações Operacionais' })).toBeVisible();
		await expect(page.getByText('Possível duplicidade')).toHaveCount(0);
		await expect(page.getByText('Características em comum')).toHaveCount(0);
		expect(requests).toHaveLength(1);

		await fillOperational(page);
		await nextButton(page).click();
		await expect(
			page.getByRole('heading', { name: 'Informações Complementares e Anexos' })
		).toBeVisible();
		await expect(page.getByText('Características em comum')).toHaveCount(0);
		expect(requests).toHaveLength(1);

		await page.getByRole('button', { name: /Etapa 2: Demanda/ }).click();
		await expect(page.getByRole('heading', { name: 'Identificação da Demanda' })).toBeVisible();
		await nextButton(page).click();
		await expect(page.getByRole('heading', { name: 'Informações Operacionais' })).toBeVisible();
		expect(requests).toHaveLength(1);
	});

	const invalidDuplicateResponses = [
		{
			name: 'item fora do contrato',
			body: {
				confidence: 'high',
				items: [{ ...DUPLICATE_RESPONSES.medium.items[0], period: '2026-Q9' }]
			}
		},
		{
			name: 'confidence fora do contrato',
			body: { confidence: 'critical', items: [] }
		},
		{
			name: 'items não-array',
			body: { confidence: 'high', items: null }
		}
	];

	for (const scenario of invalidDuplicateResponses) {
		test(`resposta 200 com ${scenario.name} degrada e permite continuar`, async ({ page }) => {
			const requests = checkRequests(page);
			await mockDuplicateCheckResponse(page, scenario.body);
			await openDemandStep(page);
			await nextButton(page).click();

			await expect(page.getByRole('heading', { name: 'Informações Operacionais' })).toBeVisible();
			await expect(page.getByRole('dialog')).toHaveCount(0);
			await expect(page.getByText('Características em comum')).toHaveCount(0);
			expect(requests).toHaveLength(1);
		});
	}

	test('não consulta duplicidade antes de validar a aba de Demanda', async ({ page }) => {
		const requests = checkRequests(page);
		await mockDuplicateRoutes(page, { check: 'high' });
		await openDemandStep(page);

		await page.getByLabel('Título resumido da solicitação').fill('');
		await nextButton(page).click();

		await expect(page.getByText('Campo obrigatório.').first()).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Identificação da Demanda' })).toBeVisible();
		expect(requests).toHaveLength(0);
	});

	test('erro 500 degrada e permite continuar', async ({ page }) => {
		const requests = checkRequests(page);
		await mockDuplicateRoutes(page, { check: 'error' });
		await openDemandStep(page);

		await nextButton(page).click();

		await expect(page.getByRole('heading', { name: 'Informações Operacionais' })).toBeVisible();
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(page.getByText('Possível duplicidade')).toHaveCount(0);
		await expect(page.getByText('Características em comum')).toHaveCount(0);
		expect(requests).toHaveLength(1);

		await page.getByRole('button', { name: /Etapa 2: Demanda/ }).click();
		await expect(page.getByRole('heading', { name: 'Identificação da Demanda' })).toBeVisible();
		await nextButton(page).click();
		await expect(page.getByRole('heading', { name: 'Informações Operacionais' })).toBeVisible();
		expect(requests).toHaveLength(2);
	});

	test('erro de rede degrada e permite continuar', async ({ page }) => {
		const requests = checkRequests(page);
		await page.route(DUPLICATE_CHECK_ROUTE, (route) => route.abort('failed'));
		await openDemandStep(page);

		await nextButton(page).click();

		await expect(page.getByRole('heading', { name: 'Informações Operacionais' })).toBeVisible();
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(page.getByText('Possível duplicidade')).toHaveCount(0);
		expect(requests).toHaveLength(1);
	});

	test('alta revisada bloqueia o salto pelo stepper e preserva o destino', async ({ page }) => {
		let scenario: 'none' | 'high' = 'none';

		await page.route(DUPLICATE_CHECK_ROUTE, async (route) => {
			if (route.request().method() !== 'POST') {
				await route.fallback();
				return;
			}

			const response = scenario === 'high' ? DUPLICATE_RESPONSES.high : DUPLICATE_RESPONSES.none;

			await route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify(response)
			});
		});

		await openDemandStep(page);
		await nextButton(page).click();
		await expect(page.getByRole('heading', { name: 'Informações Operacionais' })).toBeVisible();

		await fillOperational(page);
		await nextButton(page).click();
		await expect(
			page.getByRole('heading', { name: 'Informações Complementares e Anexos' })
		).toBeVisible();

		await page.getByRole('button', { name: /Etapa 2: Demanda/ }).click();
		scenario = 'high';
		await page
			.getByLabel('Título resumido da solicitação')
			.fill('Automatizar conciliação bancária revisada');
		await nextButton(page).click();

		const dialog = page.getByRole('dialog', { name: 'Possível duplicidade' });
		await expect(dialog).toBeVisible();
		await dialog.getByRole('button', { name: 'Revisar minha solicitação' }).click();
		await expect(dialog).toBeHidden();

		// Volta para a etapa 1 e tenta saltar direto para a 4 pelo stepper.
		await page.getByRole('button', { name: /Etapa 1: Identificação/ }).click();
		await page.getByRole('button', { name: /Etapa 4: Complementar/ }).click();
		await expect(dialog).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Identificação da Demanda' })).toBeVisible();
		await expect(
			page.getByRole('heading', { name: 'Informações Complementares e Anexos' })
		).toBeHidden();

		await dialog.getByRole('button', { name: 'Criar mesmo assim' }).click();
		await expect(dialog).toBeHidden();
		await expect(
			page.getByRole('heading', { name: 'Informações Complementares e Anexos' })
		).toBeVisible();
	});

	test('média pelo stepper mantém a Demanda e preserva o destino', async ({ page }) => {
		let scenario: 'none' | 'medium' = 'none';

		await page.route(DUPLICATE_CHECK_ROUTE, async (route) => {
			if (route.request().method() !== 'POST') {
				await route.fallback();
				return;
			}

			const response =
				scenario === 'medium' ? DUPLICATE_RESPONSES.medium : DUPLICATE_RESPONSES.none;

			await route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify(response)
			});
		});

		const requests = checkRequests(page);

		await openDemandStep(page);
		await nextButton(page).click();
		await expect(page.getByRole('heading', { name: 'Informações Operacionais' })).toBeVisible();

		await fillOperational(page);
		await nextButton(page).click();
		await expect(
			page.getByRole('heading', { name: 'Informações Complementares e Anexos' })
		).toBeVisible();

		await page.getByRole('button', { name: /Etapa 2: Demanda/ }).click();
		scenario = 'medium';
		await page
			.getByLabel('Título resumido da solicitação')
			.fill('Automatizar conciliação bancária revisada');

		// Volta para a etapa 1 e tenta saltar direto para a 4 pelo stepper.
		await page.getByRole('button', { name: /Etapa 1: Identificação/ }).click();
		await page.getByRole('button', { name: /Etapa 4: Complementar/ }).click();

		const alert = page.getByRole('region', { name: 'Características em comum' });
		await expect(alert).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Identificação da Demanda' })).toBeVisible();
		await expect(
			page.getByRole('heading', { name: 'Informações Complementares e Anexos' })
		).toBeHidden();
		expect(requests).toHaveLength(2);

		await nextButton(page).click();
		await expect(alert).toBeHidden();
		await expect(
			page.getByRole('heading', { name: 'Informações Complementares e Anexos' })
		).toBeVisible();
		// O avanço usa o alerta memoizado, sem repetir o POST.
		expect(requests).toHaveLength(2);
	});

	test('destino do stepper não sobrevive à edição da Demanda', async ({ page }) => {
		let scenario: 'none' | 'medium' = 'none';

		await page.route(DUPLICATE_CHECK_ROUTE, async (route) => {
			if (route.request().method() !== 'POST') {
				await route.fallback();
				return;
			}

			const response =
				scenario === 'medium' ? DUPLICATE_RESPONSES.medium : DUPLICATE_RESPONSES.none;

			await route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify(response)
			});
		});

		await openDemandStep(page);
		await nextButton(page).click();
		await expect(page.getByRole('heading', { name: 'Informações Operacionais' })).toBeVisible();
		await fillOperational(page);
		await nextButton(page).click();
		await expect(
			page.getByRole('heading', { name: 'Informações Complementares e Anexos' })
		).toBeVisible();

		await page.getByRole('button', { name: /Etapa 2: Demanda/ }).click();
		scenario = 'medium';
		await page
			.getByLabel('Título resumido da solicitação')
			.fill('Automatizar conciliação bancária revisada');

		// Recebe o alerta médio em um salto para a etapa 4.
		await page.getByRole('button', { name: /Etapa 1: Identificação/ }).click();
		await page.getByRole('button', { name: /Etapa 4: Complementar/ }).click();
		const alert = page.getByRole('region', { name: 'Características em comum' });
		await expect(alert).toBeVisible();

		// Editar a Demanda invalida o alerta e o destino preservado.
		scenario = 'none';
		await page
			.getByLabel('Título resumido da solicitação')
			.fill('Automatizar conciliação bancária revisada de novo');
		await expect(alert).toBeHidden();

		await nextButton(page).click();
		await expect(page.getByRole('heading', { name: 'Informações Operacionais' })).toBeVisible();
		await expect(
			page.getByRole('heading', { name: 'Informações Complementares e Anexos' })
		).toBeHidden();
	});
});
