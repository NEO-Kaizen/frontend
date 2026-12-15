import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import QuickViewModal from './QuickViewModal.svelte';
import type { RequestSummary } from '$lib/types/request';

vi.mock('$app/state', () => ({
	page: {
		data: { portalConfig: { statuses: [] } }
	}
}));

vi.mock('$app/paths', () => ({
	resolve: (_route: string, params?: Record<string, string>) =>
		params?.protocolo ? `/protocolo/${params.protocolo}` : '/'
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
	it('exibe o resumo da solicitação', () => {
		render(QuickViewModal, {
			props: {
				request,
				onclose: vi.fn()
			}
		});

		expect(screen.getByRole('dialog')).toBeInTheDocument();
		expect(screen.getByText('Demanda fictícia')).toBeInTheDocument();
		expect(screen.getByText('Processo fictício')).toBeInTheDocument();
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

	it('fecha o modal e aponta para o detalhe completo', async () => {
		const onclose = vi.fn();

		render(QuickViewModal, {
			props: {
				request,
				onclose
			}
		});

		const detailLink = screen.getByRole('link', { name: 'Abrir detalhe completo' });

		expect(detailLink).toHaveAttribute('href', '/protocolo/MAAT-8K3P-9X2M');

		detailLink.addEventListener('click', (event) => event.preventDefault());
		await fireEvent.click(detailLink);

		expect(onclose).toHaveBeenCalledTimes(1);
	});
});
