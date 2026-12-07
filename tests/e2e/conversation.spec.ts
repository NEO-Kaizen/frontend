import { expect, test } from '@playwright/test';
import { loginOnPage, PROTOCOLS } from './support/rf20';

test.describe('RF21 — Conversa no acompanhamento', () => {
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
		await expect(
			page.getByText('Recebemos sua solicitação e vamos acompanhar o andamento por aqui.', {
				exact: false
			})
		).toBeVisible();
		await expect(page.getByText('Roberta Analista', { exact: true })).toBeVisible();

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
});
