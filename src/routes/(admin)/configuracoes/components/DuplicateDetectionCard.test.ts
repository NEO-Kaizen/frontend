import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DuplicateDetectionCard from './DuplicateDetectionCard.svelte';

const mocks = vi.hoisted(() => ({
	page: {
		data: {
			user: {
				id: '1',
				name: 'Pessoa Fictícia',
				email: 'pessoa@exemplo.invalid',
				avatarUrl: null,
				profile: { id: '3', name: 'Administrador', isRoot: false },
				isRoot: false,
				mustChangePassword: false,
				permissions: [{ key: 'portal_setting:manage', custody: 'global' }]
			}
		}
	},
	saveDuplicateDetection: vi.fn(),
	notifySectionSave: vi.fn(() => true),
	invalidateAll: vi.fn()
}));

vi.mock('$app/state', () => ({ page: mocks.page }));
vi.mock('$app/navigation', () => ({ invalidateAll: mocks.invalidateAll }));
vi.mock('$lib/services/access.service', () => ({ has: () => true }));
vi.mock('$lib/config/portal-config.service', () => ({
	saveDuplicateDetection: mocks.saveDuplicateDetection
}));
vi.mock('$lib/utils/feedback', () => ({
	notifySectionSave: mocks.notifySectionSave
}));

describe('DuplicateDetectionCard', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.notifySectionSave.mockReturnValue(true);
		mocks.saveDuplicateDetection.mockImplementation(async (payload) => ({
			ok: true,
			data: payload
		}));
	});

	it('descreve a detecção com a linguagem de possíveis duplicidades', () => {
		render(DuplicateDetectionCard, {
			props: {
				initial: { enabled: true, completedWindowMonths: 6 },
				loadError: null
			}
		});

		expect(screen.getByText(/possíveis duplicidades/)).toBeInTheDocument();
		expect(screen.getByText(/Solicitações parecidas/)).toBeInTheDocument();
		expect(screen.queryByText(/características em comum/)).not.toBeInTheDocument();
	});

	it('salva a flag desligada somente após confirmação', async () => {
		render(DuplicateDetectionCard, {
			props: {
				initial: { enabled: true, completedWindowMonths: 6 },
				loadError: null
			}
		});

		await fireEvent.click(screen.getByRole('checkbox', { name: /Ativar detecção de duplicidade/ }));
		await fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

		expect(mocks.saveDuplicateDetection).not.toHaveBeenCalled();
		expect(screen.getByText('Desligar a detecção de duplicidade?')).toBeInTheDocument();

		// O jsdom não implementa `showModal()`; o conteúdo do diálogo continua no
		// DOM e o clique no botão de confirmação segue o fluxo real do componente.
		const confirmButton = screen.getByText('Desligar').closest('button');
		expect(confirmButton).not.toBeNull();
		await fireEvent.click(confirmButton as HTMLButtonElement);

		await waitFor(() => {
			expect(mocks.saveDuplicateDetection).toHaveBeenCalledWith({
				enabled: false,
				completedWindowMonths: 6
			});
		});
	});

	it('salva a janela alterada sem confirmação', async () => {
		render(DuplicateDetectionCard, {
			props: {
				initial: { enabled: true, completedWindowMonths: 3 },
				loadError: null
			}
		});

		await fireEvent.input(screen.getByLabelText('Janela de conclusão (meses)'), {
			target: { value: '12' }
		});
		await fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

		await waitFor(() => {
			expect(mocks.saveDuplicateDetection).toHaveBeenCalledWith({
				enabled: true,
				completedWindowMonths: 12
			});
		});
	});

	it('bloqueia o salvamento e exibe erro para janela fora de 1..36', async () => {
		render(DuplicateDetectionCard, {
			props: {
				initial: { enabled: true, completedWindowMonths: 3 },
				loadError: null
			}
		});

		await fireEvent.input(screen.getByLabelText('Janela de conclusão (meses)'), {
			target: { value: '37' }
		});

		expect(screen.getByRole('alert')).toHaveTextContent(
			'Informe um número inteiro entre 1 e 36 meses.'
		);
		expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
		expect(mocks.saveDuplicateDetection).not.toHaveBeenCalled();
	});

	it('bloqueia edição e salvamento quando a leitura falha', async () => {
		render(DuplicateDetectionCard, {
			props: {
				initial: null,
				loadError: { message: 'Falha ao carregar.' }
			}
		});

		expect(screen.getByRole('alert')).toHaveTextContent(
			'Não foi possível carregar a configuração de duplicidade.'
		);
		expect(screen.getByRole('checkbox', { name: /Ativar detecção de duplicidade/ })).toBeDisabled();
		expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
	});
});
