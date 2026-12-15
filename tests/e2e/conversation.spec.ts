import { expect, test } from '@playwright/test';
import { API_URL, loginApi, loginOnPage, PROTOCOLS } from './support/rf20';

const REQUESTER_EMAIL = 'fabio.solicitante@email.com';
const RESPONSIBLE_EMAIL = 'roberta.analista@email.com';
const MAPPING_RESPONSIBLE_EMAIL = 'bruno.analista@email.com';
const MAPPING_RESPONSIBLE_PROFESSIONAL_ID = '650e8400-e29b-41d4-a716-446655440003';

function credentials(email: string): { email: string; password: string } {
	const password = process.env.E2E_PASSWORD;

	if (!password) throw new Error('Defina E2E_PASSWORD.');

	return { email, password };
}

async function loginOnPageAs(page: import('@playwright/test').Page, email: string): Promise<void> {
	const password = process.env.E2E_PASSWORD;

	if (!password) throw new Error('Defina E2E_PASSWORD.');

	const response = await page.request.post(`${API_URL}/auth/login`, {
		data: { email, password }
	});

	expect(response.ok()).toBeTruthy();
}

async function waitForHydration(page: import('@playwright/test').Page): Promise<void> {
	await page.waitForSelector('[data-testid="spec-tabs"][data-hydrated="true"]');
}

async function sendResponsibleMessage(content: string): Promise<void> {
	await withResponsibleApi(async (api) => {
		await api.patch(`/requests/${PROTOCOLS.requester}/conversation/response`, {
			data: { unlocked: true }
		});
		const created = await api.post(`/requests/${PROTOCOLS.requester}/conversation/messages`, {
			data: { content }
		});
		expect(created.status()).toBe(201);
	});
}

async function withResponsibleApi(
	callback: (api: import('@playwright/test').APIRequestContext) => Promise<void>
): Promise<void> {
	const api = await loginApi('roberta.analista@email.com');

	try {
		await callback(api);
	} finally {
		await api.dispose();
	}
}

async function withRequesterApi(
	callback: (api: import('@playwright/test').APIRequestContext) => Promise<void>
): Promise<void> {
	const api = await loginApi('fabio.solicitante@email.com');

	try {
		await callback(api);
	} finally {
		await api.dispose();
	}
}

test.describe('RF21 — Conversa no acompanhamento', () => {
	test.beforeAll(async () => {
		const api = await loginApi(RESPONSIBLE_EMAIL);

		try {
			const response = await api.get(`/requests/${PROTOCOLS.requester}/conversation?limit=50`);

			expect(response.ok()).toBeTruthy();

			const data = (await response.json()) as { items: unknown[] };

			expect(
				data.items.length,
				'Rode `npm run seed:run` no backend antes desta suíte: a Conversa do seed deve ter exatamente uma Mensagem.'
			).toBe(1);
		} finally {
			await api.dispose();
		}
	});

	test.beforeEach(async () => {
		await withResponsibleApi(async (api) => {
			const lock = await api.patch(`/requests/${PROTOCOLS.requester}/conversation/response`, {
				data: { unlocked: false }
			});
			expect(lock.ok()).toBeTruthy();
		});
	});

	test('#305 lê o histórico, mostra o estado bloqueado e desabilita o compositor', async ({
		page
	}) => {
		await loginOnPage(page, 'requester');
		await page.goto(`/acompanhar/${PROTOCOLS.requester}`);

		const conversationTab = page.getByRole('tab', { name: /Conversa/ });
		await expect(conversationTab).toBeVisible();

		await page.getByRole('tab', { name: 'Solicitação' }).focus();
		await page.keyboard.press('ArrowRight');
		await expect(page.getByRole('tab', { name: 'Pendências' })).toBeFocused();
		await page.keyboard.press('ArrowRight');
		await expect(conversationTab).toBeFocused();

		await expect(page.getByRole('heading', { name: 'Conversa', exact: true })).toBeVisible();
		await expect(page.getByTestId('conversation-state-banner')).toContainText(
			'Sua resposta está bloqueada'
		);
		await expect(page.locator('[data-testid^="conversation-message-"]').first()).toBeVisible();
		await expect(page.getByText('Roberta Analista', { exact: true }).first()).toBeVisible();

		const messages = page.locator('[data-testid^="conversation-message-"]');
		await expect(messages).not.toHaveCount(0);
		await expect(messages.first().getByText('RA', { exact: true })).toBeVisible();
		await expect(messages.first().locator('time')).toBeVisible();

		const ids = await page
			.locator('[data-message-id]')
			.evaluateAll((elements) =>
				elements.map((element) => Number(element.getAttribute('data-message-id')))
			);

		expect(ids).toEqual([...ids].sort((left, right) => left - right));
		await expect(page.getByLabel('Mensagem da Conversa')).toBeDisabled();
	});

	test('#305 mostra "Aguardando designação" e o vazio antes do Responsável', async ({ page }) => {
		await loginOnPage(page, 'pendingRequester');
		await page.goto(`/acompanhar/${PROTOCOLS.lifecycle}`);

		await page.getByRole('tab', { name: /Conversa/ }).click();

		await expect(page.getByTestId('conversation-state-banner')).toContainText(
			'Aguardando designação do Responsável'
		);
		await expect(page.getByText(/Nenhuma Mensagem ainda/)).toBeVisible();
		await expect(page.getByLabel('Mensagem da Conversa')).toBeDisabled();
	});

	test('#305 mostra loading enquanto a Conversa carrega', async ({ page }) => {
		await loginOnPage(page, 'requester');

		let release!: () => void;
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});

		await page.route(`**/requests/${PROTOCOLS.requester}/conversation*`, async (route) => {
			await gate;
			await route.continue();
		});

		await page.goto(`/acompanhar/${PROTOCOLS.requester}`);
		await page.getByRole('tab', { name: /Conversa/ }).click();

		await expect(page.getByRole('status', { name: 'Carregando Conversa' })).toBeVisible();

		release();

		await expect(
			page.getByText('Recebemos sua solicitação e vamos acompanhar o andamento por aqui.', {
				exact: false
			})
		).toBeVisible();
	});

	test('#305 mostra erro e permite tentar novamente', async ({ page }) => {
		await loginOnPage(page, 'requester');
		const conversationPattern = `**/requests/${PROTOCOLS.requester}/conversation*`;
		await page.route(conversationPattern, (route) =>
			route.fulfill({
				status: 500,
				contentType: 'application/json',
				body: JSON.stringify({ message: 'Falha simulada.' })
			})
		);

		await page.goto(`/acompanhar/${PROTOCOLS.requester}`);
		await page.getByRole('tab', { name: /Conversa/ }).click();

		await expect(page.getByTestId('conversation-thread').getByRole('alert')).toContainText(
			'Não foi possível carregar a Conversa.'
		);

		await page.unroute(conversationPattern);
		await page.getByRole('button', { name: 'Tentar novamente' }).click();

		await expect(
			page.getByText('Recebemos sua solicitação e vamos acompanhar o andamento por aqui.', {
				exact: false
			})
		).toBeVisible();
	});

	test('#306 responde, edita e exclui a própria Mensagem quando a resposta está liberada', async ({
		page
	}) => {
		await withResponsibleApi(async (api) => {
			const unlock = await api.patch(`/requests/${PROTOCOLS.requester}/conversation/response`, {
				data: { unlocked: true }
			});
			expect(unlock.ok()).toBeTruthy();
		});

		await loginOnPage(page, 'requester');
		await page.goto(`/acompanhar/${PROTOCOLS.requester}`);
		await page.getByRole('tab', { name: /Conversa/ }).click();

		await expect(page.getByTestId('conversation-state-banner')).toContainText('liberada');

		const marker = Date.now();
		const original = `Mensagem de teste E2E #306 ${marker}`;
		const edited = `Mensagem editada E2E #306 ${marker}`;

		const composer = page.getByLabel('Mensagem da Conversa');
		await expect(composer).toBeEnabled();
		await composer.fill(original);
		await page.getByRole('button', { name: 'Enviar' }).click();

		await expect(page.getByText(original)).toBeVisible();

		const sentMessage = page
			.locator('[data-testid^="conversation-message-"]')
			.filter({ hasText: original });
		await sentMessage.getByRole('button', { name: /Editar Mensagem/ }).click();
		await page.locator('#conversation-edit').fill(edited);
		await page.getByRole('button', { name: 'Salvar' }).click();

		const editedMessage = page
			.locator('[data-testid^="conversation-message-"]')
			.filter({ hasText: edited });
		await expect(editedMessage).toBeVisible();
		await expect(editedMessage.getByText('editada', { exact: true })).toBeVisible();
		await expect(page.getByText(original)).toHaveCount(0);

		const messageId = await editedMessage.getAttribute('data-message-id');
		expect(messageId).toBeTruthy();

		await editedMessage.getByRole('button', { name: /Excluir Mensagem/ }).click();
		await page.getByRole('button', { name: 'Remover', exact: true }).click();

		await expect(page.getByTestId(`conversation-deleted-${messageId}`)).toBeVisible();
		await expect(page.getByText(edited)).toHaveCount(0);
	});

	test('#307 envia só anexo, baixa o arquivo e remove os anexos no tombstone', async ({ page }) => {
		await withResponsibleApi(async (api) => {
			const unlock = await api.patch(`/requests/${PROTOCOLS.requester}/conversation/response`, {
				data: { unlocked: true }
			});
			expect(unlock.ok()).toBeTruthy();
		});

		await loginOnPage(page, 'requester');
		await page.goto(`/acompanhar/${PROTOCOLS.requester}`);
		await page.getByRole('tab', { name: /Conversa/ }).click();

		const fileName = `evidencia-${Date.now()}.pdf`;
		const fileInput = page.getByTestId('conversation-file-input');
		await fileInput.setInputFiles({
			name: fileName,
			mimeType: 'application/pdf',
			buffer: Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n')
		});

		await expect(page.getByText(fileName)).toBeVisible();
		await page.getByRole('button', { name: 'Enviar' }).click();
		await expect(page.getByText(fileName)).toBeVisible();

		const attachmentMessage = page
			.locator('[data-testid^="conversation-message-"]')
			.filter({ hasText: fileName });
		await expect(attachmentMessage).toBeVisible();

		const downloadPromise = page.waitForEvent('download');
		await attachmentMessage.getByRole('button', { name: new RegExp(`Baixar ${fileName}`) }).click();
		const download = await downloadPromise;
		expect(download.suggestedFilename()).toBe(fileName);

		const editedText = `Mensagem sem anexo E2E #307 ${Date.now()}`;
		await attachmentMessage.getByRole('button', { name: /Editar Mensagem/ }).click();
		await page.locator('#conversation-edit').fill(editedText);
		await page.getByRole('button', { name: 'Remover', exact: true }).first().click();
		await page.getByRole('button', { name: 'Salvar' }).click();

		await expect(page.getByText(fileName)).toHaveCount(0);
		const editedMessage = page
			.locator('[data-testid^="conversation-message-"]')
			.filter({ hasText: editedText });
		await expect(editedMessage).toBeVisible();

		await editedMessage.getByRole('button', { name: /Excluir Mensagem/ }).click();
		await page.getByRole('button', { name: 'Remover', exact: true }).click();
		await expect(page.getByText(editedText)).toHaveCount(0);
	});

	test('#308 referencia um detalhe no compositor e navega pelo chip', async ({ page }) => {
		await withResponsibleApi(async (api) => {
			const unlock = await api.patch(`/requests/${PROTOCOLS.requester}/conversation/response`, {
				data: { unlocked: true }
			});
			expect(unlock.ok()).toBeTruthy();
		});

		await loginOnPage(page, 'requester');
		await page.goto(`/acompanhar/${PROTOCOLS.requester}`);
		await page.getByRole('tab', { name: /Conversa/ }).click();

		const marker = `E2E campo ${Date.now()}`;
		const composer = page.getByLabel('Mensagem da Conversa');
		await composer.fill(`Veja ${marker} #Cat`);
		await expect(page.getByRole('listbox', { name: 'Referências da solicitação' })).toBeVisible();
		await page.getByRole('option', { name: /Categoria/ }).click();

		await expect(composer).toHaveValue(`Veja ${marker} #Categoria`);
		await page.getByRole('button', { name: 'Enviar' }).click();

		const sentMessage = page
			.locator('[data-testid^="conversation-message-"]')
			.filter({ hasText: marker });
		await expect(sentMessage).toBeVisible();
		await expect(sentMessage.locator('.message-content')).toContainText('#Categoria');
		await expect(sentMessage.locator('.message-content')).toContainText('Automação');
		await expect(sentMessage.locator('.reference-list')).toHaveCount(0);

		await sentMessage.getByRole('button', { name: /Categoria/ }).click();
		await expect(page.getByRole('tab', { name: /Solicitação/ })).toHaveAttribute(
			'aria-selected',
			'true'
		);
		await expect(page.locator('#tracking-demand-trigger')).toHaveAttribute('aria-expanded', 'true');
		await expect(page.locator('#tracking-demand')).toHaveClass(/conversation-highlight/);
	});

	test('#308 referência de Pendência abre a aba e rola até o item', async ({ page }) => {
		await withResponsibleApi(async (api) => {
			const unlock = await api.patch(`/requests/${PROTOCOLS.requester}/conversation/response`, {
				data: { unlocked: true }
			});
			expect(unlock.ok()).toBeTruthy();
		});

		await loginOnPage(page, 'requester');
		await page.goto(`/acompanhar/${PROTOCOLS.requester}`);
		await page.getByRole('tab', { name: /Conversa/ }).click();

		const marker = `E2E pendência ${Date.now()}`;
		const composer = page.getByLabel('Mensagem da Conversa');
		await composer.fill(`Veja ${marker} #Pend`);
		await page.getByRole('option', { name: /Pendência/ }).click();
		await page.getByRole('button', { name: 'Enviar' }).click();

		const sentMessage = page
			.locator('[data-testid^="conversation-message-"]')
			.filter({ hasText: marker });
		await sentMessage.getByRole('button', { name: /Pendência/ }).click();

		await expect(page.getByRole('tab', { name: /Pendências/ })).toHaveAttribute(
			'aria-selected',
			'true'
		);
		const item = page.locator('[data-pendency-item-id="00000000-0000-4000-8000-000000000099"]');
		await expect(item).toBeVisible();
		await expect(item).toHaveClass(/conversation-highlight/);
	});

	test('#308 referência de anexo baixa o arquivo original', async ({ page }) => {
		await withResponsibleApi(async (api) => {
			const unlock = await api.patch(`/requests/${PROTOCOLS.requester}/conversation/response`, {
				data: { unlocked: true }
			});
			expect(unlock.ok()).toBeTruthy();
		});

		await loginOnPage(page, 'requester');
		await page.goto(`/acompanhar/${PROTOCOLS.requester}`);
		await page.getByRole('tab', { name: /Conversa/ }).click();

		const marker = `E2E anexo ${Date.now()}`;
		const composer = page.getByLabel('Mensagem da Conversa');
		await composer.fill(`Veja ${marker} #fluxo_atual`);
		await expect(page.getByRole('option', { name: /fluxo_atual\.pdf/ })).toBeVisible();
		await page.keyboard.press('Enter');
		await page.getByRole('button', { name: 'Enviar' }).click();

		const sentMessage = page
			.locator('[data-testid^="conversation-message-"]')
			.filter({ hasText: marker });
		const downloadPromise = page.waitForEvent('download');
		await sentMessage.getByRole('button', { name: /fluxo_atual\.pdf/ }).click();
		const download = await downloadPromise;

		expect(download.suggestedFilename()).toBe('fluxo_atual.pdf');
	});

	test('#309 detalhe interno lê a Conversa, envia e libera/bloqueia a resposta', async ({
		page
	}) => {
		await loginOnPageAs(page, RESPONSIBLE_EMAIL);
		await page.goto(`/fila/${PROTOCOLS.requester}`);
		await waitForHydration(page);

		const conversationTab = page.getByRole('tab', { name: /Conversa/ });
		await expect(conversationTab).toBeVisible();
		await conversationTab.click();
		await expect(page).toHaveURL(/aba=conversa/);

		await expect(page.getByRole('heading', { name: 'Conversa', exact: true })).toBeVisible();
		await expect(page.getByTestId('conversation-state-banner')).toBeVisible();
		await expect(page.getByRole('button', { name: 'Liberar resposta' })).toBeVisible();

		const marker = `Mensagem interna E2E #309 ${Date.now()}`;
		await page.getByLabel('Mensagem da Conversa').fill(marker);
		await page.getByRole('button', { name: 'Enviar' }).click();
		await expect(page.getByText(marker)).toBeVisible();
		await expect(page.getByText('Roberta Analista').first()).toBeVisible();
		await expect(page.locator('[data-testid^="conversation-message-"] time').first()).toBeVisible();

		await page.getByRole('button', { name: 'Liberar resposta' }).click();
		await expect(page.getByRole('button', { name: 'Bloquear resposta' })).toBeVisible();
		await expect(page.getByTestId('conversation-state-banner')).toContainText('liberada');

		await page.getByRole('button', { name: 'Bloquear resposta' }).click();
		await expect(page.getByRole('button', { name: 'Liberar resposta' })).toBeVisible();
		await expect(page.getByTestId('conversation-state-banner')).toContainText('bloqueada');
	});

	test('#309 esconde a aba para quem não tem custódia da Conversa', async ({ page }) => {
		await loginOnPageAs(page, MAPPING_RESPONSIBLE_EMAIL);
		await page.goto(`/fila/${PROTOCOLS.requester}`);
		await waitForHydration(page);

		await expect(page.getByRole('tab', { name: /Conversa/ })).toHaveCount(0);
	});

	test('#310 autor edita/exclui e o Responsável modera outra Mensagem', async ({ page }) => {
		await loginOnPageAs(page, RESPONSIBLE_EMAIL);
		await page.goto(`/fila/${PROTOCOLS.requester}`);
		await waitForHydration(page);
		await page.getByRole('tab', { name: /Conversa/ }).click();

		const ownMarker = `Mensagem própria #310 ${Date.now()}`;
		await page.getByLabel('Mensagem da Conversa').fill(ownMarker);
		await page.getByRole('button', { name: 'Enviar' }).click();
		await expect(page.getByText(ownMarker)).toBeVisible();

		const ownMessage = page
			.locator('[data-testid^="conversation-message-"]')
			.filter({ hasText: ownMarker });
		await ownMessage.getByRole('button', { name: /Editar Mensagem/ }).click();
		const editedMarker = `${ownMarker} editada`;
		await page.locator('#conversation-edit').fill(editedMarker);
		await page.getByRole('button', { name: 'Salvar' }).click();
		await expect(page.getByText(editedMarker)).toBeVisible();

		const editedMessage = page
			.locator('[data-testid^="conversation-message-"]')
			.filter({ hasText: editedMarker });
		await editedMessage.getByRole('button', { name: /Excluir Mensagem/ }).click();
		await page.getByRole('button', { name: 'Remover', exact: true }).click();
		await expect(page.getByText(editedMarker)).toHaveCount(0);

		await withResponsibleApi(async (api) => {
			await api.patch(`/requests/${PROTOCOLS.requester}/conversation/response`, {
				data: { unlocked: true }
			});
		});

		const requesterMarker = `Mensagem do Solicitante #310 ${Date.now()}`;
		await withRequesterApi(async (api) => {
			const created = await api.post(`/requests/${PROTOCOLS.requester}/conversation/messages`, {
				data: { content: requesterMarker }
			});
			expect(created.status()).toBe(201);
		});

		await page.reload();
		await waitForHydration(page);
		await page.getByRole('tab', { name: /Conversa/ }).click();

		const requesterMessage = page
			.locator('[data-testid^="conversation-message-"]')
			.filter({ hasText: requesterMarker });
		await requesterMessage.getByRole('button', { name: /Moderar Mensagem/ }).click();
		await page.getByRole('button', { name: 'Remover', exact: true }).click();
		await expect(page.getByText(requesterMarker)).toHaveCount(0);
		await expect(page.getByText('Mensagem removida', { exact: false }).last()).toBeVisible();
	});

	test('#311 anexos e Referências funcionam no detalhe interno', async ({ page }) => {
		await loginOnPageAs(page, RESPONSIBLE_EMAIL);
		await page.goto(`/fila/${PROTOCOLS.requester}`);
		await waitForHydration(page);
		await page.getByRole('tab', { name: /Conversa/ }).click();

		const fileName = `interno-${Date.now()}.pdf`;
		await page.getByTestId('conversation-file-input').setInputFiles({
			name: fileName,
			mimeType: 'application/pdf',
			buffer: Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n')
		});
		await page.getByLabel('Mensagem da Conversa').fill(`Anexo interno ${fileName}`);
		await page.getByRole('button', { name: 'Enviar' }).click();

		const attachmentMessage = page
			.locator('[data-testid^="conversation-message-"]')
			.filter({ hasText: fileName });
		await expect(attachmentMessage).toBeVisible();

		const downloadPromise = page.waitForEvent('download');
		await attachmentMessage.getByRole('button', { name: new RegExp(`Baixar ${fileName}`) }).click();
		const download = await downloadPromise;
		expect(download.suggestedFilename()).toBe(fileName);

		const marker = `Referência interna ${Date.now()}`;
		await page.getByLabel('Mensagem da Conversa').fill(`${marker} #Categoria`);
		await page.getByRole('option', { name: /Categoria/ }).click();
		await expect(page.getByLabel('Mensagem da Conversa')).toHaveValue(`${marker} #Categoria`);
		await page.getByRole('button', { name: 'Enviar' }).click();

		const referenceMessage = page
			.locator('[data-testid^="conversation-message-"]')
			.filter({ hasText: marker });
		await referenceMessage.getByRole('button', { name: /Categoria/ }).click();

		await expect(page.getByRole('tab', { name: /Informações/ })).toHaveAttribute(
			'aria-selected',
			'true'
		);
		await expect(page.locator('#section-demand-trigger')).toHaveAttribute('aria-expanded', 'true');
		await expect(page.locator('#section-demand')).toHaveClass(/conversation-highlight/);
	});

	test('#312 notificação da Conversa abre a aba e a leitura atualiza o sino', async ({ page }) => {
		await loginOnPage(page, 'requester');
		await page.goto(`/acompanhar/${PROTOCOLS.requester}`);
		await expect(page.getByRole('button', { name: /Notificações:/ })).toBeVisible({
			timeout: 15_000
		});

		const marker = `Notificação da Conversa #312 ${Date.now()}`;
		await sendResponsibleMessage(marker);

		const badge = page.getByRole('tab', { name: /Conversa/ }).locator('.tab-badge');
		await expect(badge).toBeVisible();
		await expect(badge).toHaveAttribute('aria-label', /mensagens não lidas/);

		const bell = page.getByRole('button', { name: /Notificações:/ });
		await expect(bell).not.toHaveAccessibleName(/nenhuma não lida/);
		await bell.click();

		const notification = page
			.locator('.notification-card')
			.filter({ hasText: /Nova mensagem de Roberta Analista/ })
			.first();
		await expect(notification).toBeVisible();
		await notification.click();

		await expect(page).toHaveURL(/aba=conversa/);
		await expect(page.getByRole('tab', { name: /Conversa/ })).toHaveAttribute(
			'aria-selected',
			'true'
		);
		await expect(page.getByText(marker)).toBeVisible();

		const silentMarker = `Sem toast #312 ${Date.now()}`;
		await sendResponsibleMessage(silentMarker);
		await expect(page.getByText(silentMarker)).toBeVisible();
		await expect(page.getByText(/Nova notificação:/)).toHaveCount(0);
	});

	test('#313 entrega Mensagens, recibo de leitura e digitando em tempo real', async ({
		browser
	}) => {
		await withResponsibleApi(async (api) => {
			await api.patch(`/requests/${PROTOCOLS.requester}/conversation/response`, {
				data: { unlocked: true }
			});
		});

		const requesterContext = await browser.newContext();
		const responsibleContext = await browser.newContext();
		const requesterPage = await requesterContext.newPage();
		const responsiblePage = await responsibleContext.newPage();

		try {
			await requesterContext.request.post(`${API_URL}/auth/login`, {
				data: credentials(REQUESTER_EMAIL)
			});
			await responsibleContext.request.post(`${API_URL}/auth/login`, {
				data: credentials(RESPONSIBLE_EMAIL)
			});

			await requesterPage.goto(`/acompanhar/${PROTOCOLS.requester}`);
			await requesterPage.getByRole('tab', { name: /Conversa/ }).click();
			await expect(requesterPage.locator('[data-realtime="open"]').first()).toBeVisible({
				timeout: 15_000
			});

			await responsiblePage.goto(`/fila/${PROTOCOLS.requester}`);
			await waitForHydration(responsiblePage);
			await responsiblePage.getByRole('tab', { name: /Conversa/ }).click();
			await expect(responsiblePage.locator('[data-realtime="open"]').first()).toBeVisible({
				timeout: 15_000
			});

			const requesterMarker = `Tempo real solicitante #313 ${Date.now()}`;
			await requesterPage.getByLabel('Mensagem da Conversa').fill(requesterMarker);
			await requesterPage.getByRole('button', { name: 'Enviar' }).click();
			await expect(responsiblePage.getByText(requesterMarker)).toBeVisible({ timeout: 10_000 });

			const responsibleMarker = `Tempo real responsável #313 ${Date.now()}`;
			await responsiblePage.getByLabel('Mensagem da Conversa').fill(responsibleMarker);
			await responsiblePage.getByRole('button', { name: 'Enviar' }).click();
			await expect(requesterPage.getByText(responsibleMarker)).toBeVisible({ timeout: 10_000 });

			await expect(responsiblePage.getByText('Lida', { exact: true }).last()).toBeVisible({
				timeout: 10_000
			});

			await requesterPage.getByLabel('Mensagem da Conversa').fill('digitando agora');
			await expect(responsiblePage.getByText(/está digitando/)).toBeVisible({
				timeout: 10_000
			});
		} finally {
			await requesterContext.close();
			await responsibleContext.close();
		}
	});

	test('#314 anônimo lê, responde, baixa anexos e recebe por polling', async ({ browser }) => {
		await withResponsibleApi(async (api) => {
			await api.patch(`/requests/${PROTOCOLS.requester}/conversation/response`, {
				data: { unlocked: true }
			});
		});

		const context = await browser.newContext();
		const page = await context.newPage();

		try {
			await page.goto(`/acompanhar/${PROTOCOLS.requester}`);
			await page.getByLabel('Nome completo').fill('Maria Silva');
			await page.getByLabel('E-mail corporativo').fill('maria.silva@empresa.com');
			await page.getByRole('button', { name: 'Validar e acompanhar' }).click();

			await page.getByRole('button', { name: /ANEXOS/ }).click();
			const originalDownload = page.waitForEvent('download');
			await page.getByRole('button', { name: 'Baixar fluxo_atual.pdf' }).click();
			expect((await originalDownload).suggestedFilename()).toBe('fluxo_atual.pdf');

			await page.getByRole('tab', { name: /Conversa/ }).click();
			const composer = page.getByLabel('Mensagem da Conversa');
			await expect(composer).toBeEnabled({ timeout: 10_000 });

			const anonymousMarker = `Mensagem anônima #314 ${Date.now()}`;
			await composer.fill(anonymousMarker);
			await page.getByRole('button', { name: 'Enviar' }).click();
			await expect(page.getByText(anonymousMarker)).toBeVisible();
			await expect(page.getByRole('button', { name: /Editar Mensagem/ })).toHaveCount(0);

			const fileName = `anonimo-${Date.now()}.pdf`;
			await page.getByTestId('conversation-file-input').setInputFiles({
				name: fileName,
				mimeType: 'application/pdf',
				buffer: Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n')
			});
			await page.getByLabel('Mensagem da Conversa').fill(`Anexo anônimo ${fileName}`);
			await page.getByRole('button', { name: 'Enviar' }).click();

			const attachmentMessage = page
				.locator('[data-testid^="conversation-message-"]')
				.filter({ hasText: fileName });
			const attachmentDownload = page.waitForEvent('download');
			await attachmentMessage.getByRole('button', { name: `Baixar ${fileName}` }).click();
			expect((await attachmentDownload).suggestedFilename()).toBe(fileName);

			const polledMarker = `Polling anônimo #314 ${Date.now()}`;
			await sendResponsibleMessage(polledMarker);
			await expect(page.getByText(polledMarker)).toBeVisible({ timeout: 10_000 });
		} finally {
			await context.close();
		}
	});

	test('#307 rejeita formato fora da allowlist antes do upload', async ({ page }) => {
		await withResponsibleApi(async (api) => {
			const unlock = await api.patch(`/requests/${PROTOCOLS.requester}/conversation/response`, {
				data: { unlocked: true }
			});
			expect(unlock.ok()).toBeTruthy();
		});

		await loginOnPage(page, 'requester');
		await page.goto(`/acompanhar/${PROTOCOLS.requester}`);
		await page.getByRole('tab', { name: /Conversa/ }).click();

		await page.getByTestId('conversation-file-input').setInputFiles({
			name: 'script.exe',
			mimeType: 'application/octet-stream',
			buffer: Buffer.from('MZ')
		});

		await expect(page.getByText('Formato não permitido.', { exact: false })).toBeVisible();
	});

	// Último teste: cria um Mapeamento aberto e muda a custódia da Conversa.
	test('#309 Responsável do Mapeamento aberto vê a Conversa e a triagem perde', async ({
		page
	}) => {
		const admin = await loginApi('administrador_teste@email.com');

		try {
			const put = await admin.put(`/queue/requests/${PROTOCOLS.requester}/mapping`, {
				data: {
					completeMapping: false,
					mappingAssigneeId: MAPPING_RESPONSIBLE_PROFESSIONAL_ID
				}
			});

			expect(put.ok(), `PUT mapeamento: ${put.status()} ${await put.text()}`).toBeTruthy();
		} finally {
			await admin.dispose();
		}

		await loginOnPageAs(page, MAPPING_RESPONSIBLE_EMAIL);
		await page.goto(`/fila/${PROTOCOLS.requester}`);
		await waitForHydration(page);
		await expect(page.getByRole('tab', { name: /Conversa/ })).toBeVisible();

		await loginOnPageAs(page, RESPONSIBLE_EMAIL);
		await page.goto(`/fila/${PROTOCOLS.requester}`);
		await waitForHydration(page);
		await expect(page.getByRole('tab', { name: /Conversa/ })).toHaveCount(0);
	});
});
