import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_STATUSES } from '$lib/config/portal-defaults';
import type { PortalStatus, StatusesSection } from '$lib/types/portal-config';
import StatusCard from './StatusCard.svelte';

if (!Element.prototype.getAnimations) {
	Element.prototype.getAnimations = () => [];
}

const mocks = vi.hoisted(() => ({
	page: {
		data: {
			user: { id: '1', name: 'Pessoa Fictícia', email: 'pessoa@exemplo.invalid' },
			portalConfig: { statuses: [] as PortalStatus[] },
			portalConfigLoadError: null
		}
	},
	saveStatuses: vi.fn(),
	notifySectionSave: vi.fn(() => true),
	notifyError: vi.fn()
}));

vi.mock('$app/state', () => ({ page: mocks.page }));
vi.mock('$lib/services/access.service', () => ({ has: () => true }));
vi.mock('$lib/config/portal-config.service', () => ({
	saveStatuses: mocks.saveStatuses
}));
vi.mock('$lib/utils/feedback', () => ({
	notifySectionSave: mocks.notifySectionSave,
	notifyError: mocks.notifyError
}));

function renderCard(): void {
	render(StatusCard);
}

function duplicateRow(): HTMLElement {
	const editButton = screen.getByRole('button', { name: 'Editar nome de Duplicada' });
	const row = editButton.closest('tr');
	if (!row) throw new Error('Linha do status Duplicada não encontrada.');
	return row;
}

describe('StatusCard — Status 19 Duplicada', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.page.data.portalConfig.statuses = structuredClone(DEFAULT_STATUSES);
		mocks.saveStatuses.mockImplementation(async (draft: StatusesSection) => ({
			ok: true,
			data: JSON.parse(JSON.stringify(draft))
		}));
	});

	it('exibe, renomeia e salva o 19 como status não vital', async () => {
		renderCard();

		const row = duplicateRow();
		expect(within(row).getByRole('button', { name: 'Inativar status' })).toBeEnabled();

		await fireEvent.click(within(row).getByRole('button', { name: 'Editar nome de Duplicada' }));
		const input = screen.getByRole('textbox', { name: 'Nome do status' });
		await fireEvent.input(input, { target: { value: 'Demanda repetida' } });
		await fireEvent.keyDown(input, { key: 'Enter' });
		await fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

		await waitFor(() => expect(mocks.saveStatuses).toHaveBeenCalledTimes(1));
		const [draft] = mocks.saveStatuses.mock.calls[0] as [StatusesSection];
		expect(draft.statuses.find((status) => status.id === 19)).toMatchObject({
			name: 'Demanda repetida',
			isCore: false
		});
	});

	it('desativa e salva o 19 sem erro', async () => {
		renderCard();

		await fireEvent.click(within(duplicateRow()).getByRole('button', { name: 'Inativar status' }));
		await fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

		await waitFor(() => expect(mocks.saveStatuses).toHaveBeenCalledTimes(1));
		const [draft] = mocks.saveStatuses.mock.calls[0] as [StatusesSection];
		expect(draft.statuses.find((status) => status.id === 19)?.isActive).toBe(false);
	});

	it('exibe o 19 como terminal e o inclui no filtro de status terminais', async () => {
		renderCard();

		expect(
			within(duplicateRow()).getByRole('button', { name: 'Terminal de Duplicada' })
		).toHaveAttribute('aria-pressed', 'true');

		await fireEvent.click(screen.getByRole('button', { name: 'Filtro terminal: Todas' }));
		expect(screen.getByRole('button', { name: 'Filtro terminal: Sim' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Editar nome de Duplicada' })).toBeInTheDocument();

		await fireEvent.click(screen.getByRole('button', { name: 'Filtro terminal: Sim' }));
		expect(
			screen.queryByRole('button', { name: 'Editar nome de Duplicada' })
		).not.toBeInTheDocument();
	});
});
