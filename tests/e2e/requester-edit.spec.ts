import { expect, test, type Page } from '@playwright/test';
import type {
	RequesterRequestDetails,
	TrackingDetailsResponse
} from '../../src/lib/types/requester-tracking';
import { loginPage, PROTOCOLS } from './support/rf20';

type TrackingOverrides = {
	canEdit: boolean;
	canCancel?: boolean;
	desiredDeadline?: string;
};

const protocol = PROTOCOLS.lifecycle;
const trackingPattern = `**/requests/${protocol}/tracking`;
const requestPattern = new RegExp(`/requests/${protocol}$`);

function localDateOffset(offset: number): string {
	const date = new Date();
	date.setDate(date.getDate() + offset);
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

async function overrideTracking(page: Page, overrides: TrackingOverrides): Promise<void> {
	await page.route(trackingPattern, async (route) => {
		const response = await route.fetch();
		const body = (await response.json()) as TrackingDetailsResponse;
		if (body.mode !== 'authenticated') {
			throw new Error('A massa E2E precisa retornar acompanhamento autenticado.');
		}

		const details: RequesterRequestDetails = {
			...body.details,
			status: 'Solicitação enviada',
			canEdit: overrides.canEdit,
			...(overrides.canCancel !== undefined ? { canCancel: overrides.canCancel } : {}),
			...(overrides.desiredDeadline
				? {
						operational: {
							...body.details.operational,
							desiredDeadline: overrides.desiredDeadline
						}
					}
				: {})
		};

		await route.fulfill({ response, json: { ...body, details } });
	});
}

async function openTracking(page: Page): Promise<void> {
	await loginPage(page, 'pendingRequester');
	await page.goto(`/acompanhar/${protocol}`);
	await expect(page.locator('.tracking-page')).toBeVisible();
}

async function interceptPatch(
	page: Page,
	status: number,
	body: Record<string, unknown>
): Promise<() => number> {
	let count = 0;
	await page.route(requestPattern, async (route) => {
		if (route.request().method() !== 'PATCH') {
			await route.continue();
			return;
		}

		count += 1;
		await route.fulfill({ status, json: body });
	});
	return () => count;
}

test.describe('RF27 — edição do solicitante', () => {
	test('usa canEdit no cabeçalho, antes de Cancelar solicitação', async ({ page }) => {
		await overrideTracking(page, { canEdit: true, canCancel: true });
		await openTracking(page);

		const actions = page.locator('.header-actions button');
		await expect(actions.nth(0)).toHaveText('Editar');
		await expect(actions.nth(1)).toContainText('Cancelar solicitação');
	});

	test('esconde Editar quando canEdit é false, mesmo com status enviado após triagem', async ({
		page
	}) => {
		await overrideTracking(page, { canEdit: false });
		await openTracking(page);

		await expect(page.getByRole('button', { name: 'Editar' })).toHaveCount(0);
	});

	test('salva sem bloquear o prazo antigo vencido que não foi alterado', async ({ page }) => {
		await overrideTracking(page, { canEdit: true, desiredDeadline: localDateOffset(-2) });
		const patchCount = await interceptPatch(page, 200, { protocol, updated: false });
		await openTracking(page);
		await page.getByRole('button', { name: 'Editar' }).click();
		await page.getByRole('button', { name: 'Salvar' }).click();

		await expect(page.locator('.save-feedback.save-success')).toHaveText(
			'Alterações salvas com sucesso.'
		);
		expect(patchCount()).toBe(1);
	});

	test('bloqueia localmente a alteração do prazo para uma data passada', async ({ page }) => {
		await overrideTracking(page, { canEdit: true, desiredDeadline: localDateOffset(2) });
		let patchCount = 0;
		await page.route(requestPattern, async (route) => {
			if (route.request().method() === 'PATCH') {
				patchCount += 1;
				await route.abort();
				return;
			}
			await route.continue();
		});
		await openTracking(page);
		await page.getByRole('button', { name: 'Editar' }).click();
		await page.getByLabel('Prazo Desejado').fill(localDateOffset(-1));
		await page.getByRole('button', { name: 'Salvar' }).click();

		await expect(page.getByText('Informe uma data igual ou posterior a hoje.')).toBeVisible();
		expect(patchCount).toBe(0);
	});

	test('mostra erro 422 no campo correspondente', async ({ page }) => {
		await overrideTracking(page, { canEdit: true, desiredDeadline: localDateOffset(2) });
		await interceptPatch(page, 422, {
			message: 'Verifique os campos informados.',
			code: 'VALIDATION_ERROR',
			fields: { 'operational.desiredDeadline': 'O prazo informado não é permitido.' }
		});
		await openTracking(page);
		await page.getByRole('button', { name: 'Editar' }).click();
		await page.getByRole('button', { name: 'Salvar' }).click();

		await expect(page.getByText('O prazo informado não é permitido.')).toBeVisible();
		await expect(page.getByText('Esta solicitação não pode mais ser editada')).toHaveCount(0);
	});

	test('mostra a mensagem específica para rf27_not_eligible', async ({ page }) => {
		await overrideTracking(page, { canEdit: true, desiredDeadline: localDateOffset(2) });
		await interceptPatch(page, 422, {
			message: 'Elegibilidade alterada.',
			code: 'rf27_not_eligible'
		});
		await openTracking(page);
		await page.getByRole('button', { name: 'Editar' }).click();
		await page.getByRole('button', { name: 'Salvar' }).click();

		await expect(page.getByText('Esta solicitação não pode mais ser editada')).toBeVisible();
	});
});
