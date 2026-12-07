import { expect, test } from '@playwright/test';

const PROTOCOL = 'MAAT-8K3P-9X2M';
const API_URL = process.env.E2E_API_URL ?? 'http://localhost:3000';
const REQUESTER = { email: 'fabio.solicitante@email.com', password: 'steste123' };

async function loginAsRequester(page: import('@playwright/test').Page): Promise<void> {
	const response = await page.request.post(`${API_URL}/auth/login`, {
		data: REQUESTER
	});

	expect(response.ok()).toBeTruthy();
}

test.describe('RF21 — Conversa no acompanhamento', () => {
	test('#305 lê o histórico, mostra o estado bloqueado e desabilita o compositor', async ({
		page
	}) => {
		await loginAsRequester(page);
		await page.goto(`/acompanhar/${PROTOCOL}`);

		const conversationTab = page.getByRole('tab', { name: /Conversa/ });
		await expect(conversationTab).toBeVisible();
		await conversationTab.click();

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
		await expect(page.getByLabel('Mensagem da Conversa')).toBeDisabled();
	});
});
