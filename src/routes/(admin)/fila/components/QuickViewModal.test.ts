import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import QuickViewModal from './QuickViewModal.svelte';
import type { RequestSummary } from '$lib/types/request';

const { getInternalRequestMock } = vi.hoisted(() => ({
	getInternalRequestMock: vi.fn()
}));

vi.mock('$app/state', () => ({
	page: {
		data: { portalConfig: { statuses: [] } }
	}
}));

vi.mock('$app/paths', () => ({
	resolve: (_route: string, params?: Record<string, string>) =>
		params?.protocolo ? `/protocolo/${params.protocolo}` : '/'
}));

vi.mock('$lib/services/request.service', () => ({
	getInternalRequest: getInternalRequestMock
}));

const request: RequestSummary = {
	protocol: 'MAAT-8K3P-9X2M',
	createdAt: '2026-01-15T10:00:00.000Z',
	demandTitle: 'Demanda fictícia',
	processName: 'Processo fictício',
	priority: 'Média',
	status: 'Em triagem',
	assignee: null,
	requesterName: 'Pessoa Fictícia',
	mappingAssignee: null,
	requesterAvatarUrl: null
};

describe('QuickViewModal', () => {
	beforeEach(() => {
		getInternalRequestMock.mockReset();
	});

	it('exibe o resumo na aba Geral e usa o título resumido no campo Demanda', () => {
		render(QuickViewModal, {
			props: {
				request,
				onclose: vi.fn()
			}
		});

		expect(screen.getByRole('dialog')).toBeInTheDocument();
		expect(screen.getByRole('tab', { name: 'Geral' })).toHaveAttribute('aria-selected', 'true');
		expect(screen.getByRole('tab', { name: 'Detalhes' })).toHaveAttribute('aria-selected', 'false');
		expect(screen.getByText('Demanda fictícia')).toBeInTheDocument();
		expect(screen.getByText('MÉDIA')).toBeInTheDocument();
		expect(screen.getByText('Em triagem')).toBeInTheDocument();
		expect(screen.getByText('Sem responsável')).toBeInTheDocument();
		expect(screen.getByText('Pessoa Fictícia')).toBeInTheDocument();
	});

	it('fecha o modal pelo botão de fechar', async () => {
		const onclose = vi.fn();

		render(QuickViewModal, {
			props: {
				request,
				onclose
			}
		});

		await fireEvent.click(screen.getByLabelText('Fechar'));

		expect(onclose).toHaveBeenCalledTimes(1);
	});

	it('fecha o modal e aponta para abrir solicitação', async () => {
		const onclose = vi.fn();

		render(QuickViewModal, {
			props: {
				request,
				onclose
			}
		});

		const detailLink = screen.getByRole('link', { name: 'Abrir solicitação' });

		expect(detailLink).toHaveAttribute('href', '/protocolo/MAAT-8K3P-9X2M');

		detailLink.addEventListener('click', (event) => event.preventDefault());
		await fireEvent.click(detailLink);

		expect(onclose).toHaveBeenCalledTimes(1);
	});

	it('mostra descrição e justificativa na aba Detalhes', async () => {
		getInternalRequestMock.mockResolvedValueOnce({
			ok: true,
			data: {
				protocol: request.protocol,
				demand: {
					description: 'Descrição da necessidade de teste',
					justification: 'Justificativa da solicitação de teste'
				}
			}
		} as never);

		render(QuickViewModal, {
			props: {
				request,
				onclose: vi.fn()
			}
		});

		await fireEvent.click(screen.getByRole('tab', { name: 'Detalhes' }));

		await waitFor(() => {
			expect(screen.getByText('Descrição da necessidade de teste')).toBeInTheDocument();
		});

		expect(screen.getByText('Justificativa da solicitação de teste')).toBeInTheDocument();
		expect(getInternalRequestMock).toHaveBeenCalledWith('MAAT-8K3P-9X2M');
	});
});
