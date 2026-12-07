import { expect, test } from '@playwright/test';
import { loginApi, loginOnPage, PROTOCOLS } from './support/rf20';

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

test.describe('RF21 — Conversa no acompanhamento', () => {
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
});
