import { expect, test, type Page } from '@playwright/test';
import {
	DUPLICATE_CHECK_PATH,
	DUPLICATE_CHECK_ROUTE,
	DUPLICATE_RESPONSES,
	mockDuplicateCheckResponse,
	mockDuplicateCheckScenario,
	mockDuplicateRoutes
} from './support/duplicates';

const SOLICITATION_PATH = '/solicitacao';
const MEDIUM_ANNOUNCEMENT = 'Encontramos solicitações com características em comum.';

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
	// O rascunho só é gravado pelo efeito client-side depois da hidratação.
	// Esperar por ele evita clicar em "Avançar" antes dos handlers do Svelte.
	await page.waitForFunction(() => localStorage.getItem('maat:solicitation-form:draft') !== null);
	await fillIdentification(page);
	await page.getByRole('button', { name: 'Avançar' }).click();
	await expect(page.getByRole('heading', { name: 'Identificação da Demanda' })).toBeVisible();
	await fillDemand(page);
}

function nextButton(page: Page) {
	return page.getByRole('button', { name: 'Avançar' });
}

function duplicateAnnouncement(page: Page) {
	return page.getByRole('status', { name: 'Alertas de duplicidade' });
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

	test('alta não expõe Protocolo, score, total nem dados internos dos itens', async ({ page }) => {
		const publicItem = DUPLICATE_RESPONSES.high.items[0];
		await mockDuplicateCheckResponse(page, {
			confidence: 'high',
			items: [
				{
					...publicItem,
					protocol: 'MAAT-SECRETO',
					score: 0.99,
					total: 42,
					requesterEmail: 'terceiro@example.com'
				}
			]
		});
		await openDemandStep(page);

		await nextButton(page).click();

		const dialog = page.getByRole('dialog', { name: 'Possível duplicidade' });
		await expect(dialog).toBeVisible();
		for (const forbidden of [
			'Protocolo',
			'Score',
			'Total',
			'MAAT-SECRETO',
			'0.99',
			'terceiro@example.com',
			publicItem.publicId
		]) {
			await expect(dialog).not.toContainText(forbidden);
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

	test('média mostra Características em comum inline e o segundo Avançar libera', async ({
		page
	}) => {
		const requests = checkRequests(page);
		await mockDuplicateRoutes(page, { check: 'medium' });
		await openDemandStep(page);

		await nextButton(page).click();

		// A média mantém a Demanda visível para o usuário ler o bloco inline.
		await expect(page.getByRole('heading', { name: 'Identificação da Demanda' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Informações Operacionais' })).toBeHidden();
		await expect(page.getByRole('dialog')).toHaveCount(0);
		expect(requests).toHaveLength(1);

		const announcement = duplicateAnnouncement(page);
		await expect(announcement).toHaveText(MEDIUM_ANNOUNCEMENT);
		await expect(announcement).toHaveAttribute('role', 'status');
		await expect(announcement).toHaveAttribute('aria-live', 'polite');
		await expect(announcement).toHaveAttribute('aria-atomic', 'true');
		await expect(announcement).toHaveClass(/sr-only/);

		const alert = page.getByRole('region', { name: 'Características em comum' });
		await expect(alert).toBeVisible();
		await expect(alert).toContainText('não bloqueia o avanço do cadastro');
		await expect(alert.locator('ul > li')).toHaveCount(4);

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

		// O segundo Avançar confirma a leitura e libera o avanço sem repetir o POST.
		await nextButton(page).click();
		await expect(page.getByRole('heading', { name: 'Informações Operacionais' })).toBeVisible();
		await expect(alert).toBeHidden();
		expect(requests).toHaveLength(1);

		// O alerta continua associado à Demanda e reaparece ao voltar.
		await page.getByRole('button', { name: /Etapa 2: Demanda/ }).click();
		await expect(alert).toBeVisible();
		expect(requests).toHaveLength(1);

		// Editar a Demanda descarta o alerta e a próxima checagem roda de novo.
		await page.getByLabel('Título resumido da solicitação').fill('Conciliação revisada');
		await expect(alert).toBeHidden();
		await expect(announcement).toHaveText('');

		await nextButton(page).click();
		await expect(page.getByRole('heading', { name: 'Identificação da Demanda' })).toBeVisible();
		await expect(alert).toBeVisible();
		await expect(announcement).toHaveText(MEDIUM_ANNOUNCEMENT);
		expect(requests).toHaveLength(2);

		await nextButton(page).click();
		await expect(page.getByRole('heading', { name: 'Informações Operacionais' })).toBeVisible();
		await expect(alert).toBeHidden();
		expect(requests).toHaveLength(2);
	});

	test('nenhuma resposta não renderiza o bloco e permite continuar', async ({ page }) => {
		const requests = checkRequests(page);
		await mockDuplicateRoutes(page, { check: 'none' });
		await openDemandStep(page);

		await nextButton(page).click();

		await expect(page.getByRole('heading', { name: 'Informações Operacionais' })).toBeVisible();
		await expect(page.getByText('Possível duplicidade')).toHaveCount(0);
		await expect(page.getByText('Características em comum')).toHaveCount(0);
		await expect(duplicateAnnouncement(page)).toHaveText('');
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
		await mockDuplicateCheckScenario(page, () => scenario);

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

	test('média pelo stepper mantém o alerta e preserva o destino', async ({ page }) => {
		let scenario: 'none' | 'medium' = 'none';
		await mockDuplicateCheckScenario(page, () => scenario);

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
		await expect(page.getByRole('heading', { name: 'Identificação da Demanda' })).toBeVisible();
		await expect(
			page.getByRole('heading', { name: 'Informações Complementares e Anexos' })
		).toBeHidden();
		await expect(alert).toBeVisible();
		await expect(duplicateAnnouncement(page)).toHaveText(MEDIUM_ANNOUNCEMENT);
		expect(requests).toHaveLength(2);

		// O segundo Avançar confirma e leva ao destino preservado, sem novo POST.
		await nextButton(page).click();
		await expect(
			page.getByRole('heading', { name: 'Informações Complementares e Anexos' })
		).toBeVisible();
		await expect(alert).toBeHidden();
		expect(requests).toHaveLength(2);

		// O alerta continua associado à Demanda e não repete o POST.
		await page.getByRole('button', { name: /Etapa 2: Demanda/ }).click();
		await expect(alert).toBeVisible();
		expect(requests).toHaveLength(2);

		await nextButton(page).click();
		await expect(page.getByRole('heading', { name: 'Informações Operacionais' })).toBeVisible();
		await expect(alert).toBeHidden();
		expect(requests).toHaveLength(2);
	});

	test('destino do stepper não sobrevive à edição da Demanda', async ({ page }) => {
		let scenario: 'none' | 'high' = 'none';
		await mockDuplicateCheckScenario(page, () => scenario);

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

		// Recebe a alta em um salto para a etapa 4 e mantém o destino pendente.
		await page.getByRole('button', { name: /Etapa 1: Identificação/ }).click();
		await page.getByRole('button', { name: /Etapa 4: Complementar/ }).click();
		const dialog = page.getByRole('dialog', { name: 'Possível duplicidade' });
		await expect(dialog).toBeVisible();
		await dialog.getByRole('button', { name: 'Revisar minha solicitação' }).click();
		await expect(dialog).toBeHidden();

		// Editar a Demanda invalida o alerta e o destino preservado.
		await page
			.getByLabel('Título resumido da solicitação')
			.fill('Automatizar conciliação bancária revisada de novo');
		await nextButton(page).click();
		await expect(dialog).toBeVisible();
		await dialog.getByRole('button', { name: 'Criar mesmo assim' }).click();

		await expect(page.getByRole('heading', { name: 'Informações Operacionais' })).toBeVisible();
		await expect(
			page.getByRole('heading', { name: 'Informações Complementares e Anexos' })
		).toBeHidden();
	});
});
