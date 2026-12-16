import { render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AssignAction from './AssignAction.svelte';

const mocks = vi.hoisted(() => ({
	page: {
		data: {
			portalConfig: {
				categories: []
			}
		}
	},
	listAnalysts: vi.fn(),
	assignAnalyst: vi.fn()
}));

vi.mock('$app/state', () => ({ page: mocks.page }));
vi.mock('$lib/services/assignment.service', () => ({
	listAnalysts: mocks.listAnalysts,
	assignAnalyst: mocks.assignAnalyst
}));
vi.mock('svelte/transition', () => ({
	fly: () => ({ duration: 0 }),
	fade: () => ({ duration: 0 }),
	scale: () => ({ duration: 0 })
}));

beforeEach(() => {
	vi.clearAllMocks();
	mocks.listAnalysts.mockResolvedValue({ ok: true, data: [] });
});

describe('AssignAction — pesquisa de analista', () => {
	it('limita o tamanho do texto digitado na pesquisa ao mesmo teto das buscas da fila', async () => {
		render(AssignAction, {
			props: {
				protocol: 'MAAT-RF2A-AAA2',
				currentAssigneeId: null,
				onclose: vi.fn(),
				onSuccess: vi.fn()
			}
		});

		const searchInput = await waitFor(() =>
			screen.getByRole('textbox', { name: 'Pesquisar por nome ou especialidade' })
		);

		expect(searchInput).toHaveAttribute('maxlength', '254');
	});
});
