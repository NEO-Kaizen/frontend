import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { pageState, saveAttachmentsArchive } = vi.hoisted(() => ({
	pageState: { data: { user: null as unknown } },
	saveAttachmentsArchive: vi.fn()
}));

vi.mock('$app/state', () => ({ page: pageState }));
vi.mock('$lib/services/attachment.service', () => ({ saveAttachmentsArchive }));

const { default: RequestRowActions } = await import('./RequestRowActions.svelte');

const PROTOCOL = 'MAAT-8K3P-9X2M';

function userWith(keys: string[]) {
	return { permissions: keys.map((key) => ({ key })) };
}

async function openMenu() {
	render(RequestRowActions, { props: { protocol: PROTOCOL } });
	await fireEvent.click(screen.getByRole('button', { name: `Ações da solicitação ${PROTOCOL}` }));
	return screen.getByRole('menuitem', { name: /Baixar anexos/ });
}

beforeEach(() => {
	vi.clearAllMocks();
	pageState.data.user = null;
});

describe('RequestRowActions — Baixar anexos (RF09)', () => {
	it('consulta anônima: ação desabilitada com o motivo e sem chamada à API', async () => {
		const item = await openMenu();

		expect(item).toHaveAttribute('aria-disabled', 'true');
		expect(item).toHaveTextContent('Entre com sua conta para baixar os anexos.');
		await fireEvent.click(item);
		expect(saveAttachmentsArchive).not.toHaveBeenCalled();
	});

	it('perfil sem request:track nem request:read: desabilitada com o motivo', async () => {
		pageState.data.user = userWith(['request:create']);

		const item = await openMenu();

		expect(item).toHaveAttribute('aria-disabled', 'true');
		expect(item).toHaveTextContent('Seu perfil não permite baixar anexos.');
	});

	it.each([['request:track'], ['request:read']])(
		'com %s: baixa o ZIP da linha',
		async (permission) => {
			pageState.data.user = userWith([permission]);
			saveAttachmentsArchive.mockResolvedValueOnce(true);

			const item = await openMenu();
			expect(item).not.toHaveAttribute('aria-disabled');
			await fireEvent.click(item);

			await waitFor(() => expect(saveAttachmentsArchive).toHaveBeenCalledWith(PROTOCOL));
		}
	);
});
