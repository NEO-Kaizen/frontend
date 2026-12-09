import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SlaPolicyCard from './SlaPolicyCard.svelte';
import { DEFAULT_SLA_POLICY_VERSION } from '$lib/config/sla-policy.defaults';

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
				permissions: [{ key: 'sla_policy:manage', custody: 'global' }]
			}
		}
	},
	saveSlaPolicyVersion: vi.fn(),
	notifySectionSave: vi.fn(() => true),
	invalidateAll: vi.fn()
}));

vi.mock('$app/state', () => ({ page: mocks.page }));
vi.mock('$app/navigation', () => ({ invalidateAll: mocks.invalidateAll }));
vi.mock('$lib/services/access.service', () => ({ has: () => true }));
vi.mock('$lib/api/sla-policy.api', () => ({
	fetchSlaPolicy: vi.fn(),
	createSlaPolicyVersion: vi.fn()
}));
vi.mock('$lib/config/sla-policy.service', async () => {
	const actual = await vi.importActual<typeof import('$lib/config/sla-policy.service')>(
		'$lib/config/sla-policy.service'
	);
	return {
		...actual,
		saveSlaPolicyVersion: mocks.saveSlaPolicyVersion
	};
});
vi.mock('$lib/utils/feedback', () => ({ notifySectionSave: mocks.notifySectionSave }));

describe('SlaPolicyCard', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.notifySectionSave.mockReturnValue(true);
		mocks.saveSlaPolicyVersion.mockImplementation(async (payload) => ({ ok: true, data: payload }));
	});

	it('renderiza estados de erro e vazio', () => {
		const { rerender } = render(SlaPolicyCard, {
			props: {
				initial: null,
				loadError: {
					status: 404,
					code: 'sla_policy_no_active_version',
					message: 'Nenhuma versão vigente da política de SLA foi encontrada.'
				}
			}
		});
		expect(screen.getAllByRole('alert')[0]).toHaveTextContent(
			'Não foi possível carregar a política de SLA.'
		);
		expect(screen.getAllByText(/Nenhuma versão vigente/).length).toBeGreaterThan(0);

		rerender({ initial: null, loadError: null });
		expect(screen.getByRole('status')).toHaveTextContent(
			'Nenhuma versão vigente da política de SLA foi encontrada.'
		);
	});

	it('bloqueia salvar sem justificativa e salva payload válido', async () => {
		render(SlaPolicyCard, {
			props: { initial: structuredClone(DEFAULT_SLA_POLICY_VERSION), loadError: null }
		});

		const save = screen.getByRole('button', { name: 'Salvar' });
		expect(save).toBeDisabled();

		await fireEvent.input(screen.getByLabelText(/Justificativa/), {
			target: { value: 'Ajuste de capacidade' }
		});
		expect(screen.getByRole('button', { name: 'Salvar' })).not.toBeDisabled();

		await fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
		await waitFor(() => {
			expect(mocks.saveSlaPolicyVersion).toHaveBeenCalledTimes(1);
		});
		const payload = mocks.saveSlaPolicyVersion.mock.calls[0][0];
		expect(payload.justification).toBe('Ajuste de capacidade');
		expect(payload.matrix.assignment.mapping.critical).toBe(4);
	});

	it('mostra validação local para desenvolvimento inválido', async () => {
		render(SlaPolicyCard, {
			props: { initial: structuredClone(DEFAULT_SLA_POLICY_VERSION), loadError: null }
		});
		await fireEvent.input(screen.getByLabelText(/Justificativa/), { target: { value: 'ok' } });
		await fireEvent.input(screen.getByLabelText('Mínimo (h)'), { target: { value: '50' } });
		expect(
			screen
				.getAllByRole('alert')
				.some((el) => el.textContent?.includes('Parâmetros de desenvolvimento inválidos'))
		).toBe(true);
		expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
	});
});
