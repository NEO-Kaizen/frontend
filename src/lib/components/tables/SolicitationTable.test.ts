import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import SolicitationTable from './SolicitationTable.svelte';
import type { PaginatedResponse, RequestSummary } from '$lib/types/request';

vi.mock('$app/state', () => ({
	page: {
		data: {
			portalConfig: { statuses: [] }
		},
		url: new URL('http://localhost/')
	}
}));

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));

vi.mock('$app/navigation', () => ({ invalidateAll: vi.fn(), goto }));

vi.mock('$lib/utils/api-assets', () => ({
	resolveApiAssetUrl: (url?: string | null) => url ?? null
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

function pageOf(data: RequestSummary[]): PaginatedResponse<RequestSummary> {
	return { data, page: 1, pageSize: 5, total: data.length, totalPages: 1 };
}

describe('SolicitationTable — estados da busca', () => {
	it('mostra carregamento e marca a tabela como ocupada', () => {
		render(SolicitationTable, {
			props: { page: 1, result: null, isFetching: true, onpagechange: vi.fn() }
		});

		expect(screen.getByText(/Carregando solicitações/).closest('[role="status"]')).not.toBeNull();
		expect(screen.getByText('Atualizando…')).toBeInTheDocument();
		expect(document.querySelector('.table-container')).toHaveAttribute('aria-busy', 'true');
	});

	it('remove o carregamento e mostra mensagem de vazio quando a busca termina sem resultados', () => {
		render(SolicitationTable, {
			props: {
				page: 1,
				result: { ok: true, data: pageOf([]) },
				isFetching: false,
				emptyMessage: 'Ajuste a busca ou os filtros e tente novamente.',
				onpagechange: vi.fn()
			}
		});

		expect(screen.queryByText(/Carregando solicitações/)).not.toBeInTheDocument();
		expect(screen.queryByText('Atualizando…')).not.toBeInTheDocument();
		expect(screen.getByText('Nenhuma solicitação encontrada')).toBeInTheDocument();
		expect(screen.getByText(/Ajuste a busca ou os filtros/)).toBeInTheDocument();
	});

	it('exibe erro da API sem quebrar a página e permite repetir a busca', async () => {
		const onretry = vi.fn();

		render(SolicitationTable, {
			props: {
				page: 1,
				result: {
					ok: false,
					error: {
						status: 500,
						retryable: true,
						message: 'Não foi possível carregar a fila centralizada.'
					}
				},
				isFetching: false,
				onretry,
				onpagechange: vi.fn()
			}
		});

		expect(screen.getByRole('alert')).toHaveTextContent(
			'Não foi possível carregar a fila centralizada.'
		);
		await fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
		expect(onretry).toHaveBeenCalledTimes(1);
	});

	it('não oferece retry quando o erro não é transitório', () => {
		render(SolicitationTable, {
			props: {
				page: 1,
				result: {
					ok: false,
					error: {
						status: 403,
						retryable: false,
						message: 'Você não tem permissão para consultar estas solicitações.'
					}
				},
				isFetching: false,
				onretry: vi.fn(),
				onpagechange: vi.fn()
			}
		});

		expect(screen.getByRole('alert')).toHaveTextContent(
			'Você não tem permissão para consultar estas solicitações.'
		);
		expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
	});

	it('mostra os resultados e nenhum indicador de carregamento após sucesso', () => {
		render(SolicitationTable, {
			props: {
				page: 1,
				result: { ok: true, data: pageOf([request]) },
				isFetching: false,
				onpagechange: vi.fn()
			}
		});

		expect(screen.getByRole('link', { name: /Demanda fictícia.*#MAAT-8K3P-9X2M/ })).toHaveAttribute(
			'href',
			'/protocolo/MAAT-8K3P-9X2M'
		);
		expect(screen.queryByText(/Carregando solicitações/)).not.toBeInTheDocument();
	});

	it('abre a visualização rápida pelo protocolo quando onselect é informado', async () => {
		const onselect = vi.fn();

		render(SolicitationTable, {
			props: {
				page: 1,
				result: { ok: true, data: pageOf([request]) },
				isFetching: false,
				onselect,
				onpagechange: vi.fn()
			}
		});

		expect(screen.getByText('Demanda fictícia')).toBeInTheDocument();
		expect(screen.queryByText('Processo fictício')).not.toBeInTheDocument();

		const protocolButton = screen.getByRole('button', { name: '#MAAT-8K3P-9X2M' });

		expect(screen.queryByRole('link', { name: '#MAAT-8K3P-9X2M' })).not.toBeInTheDocument();

		await fireEvent.click(protocolButton);

		expect(onselect).toHaveBeenCalledTimes(1);
		expect(onselect).toHaveBeenCalledWith(request);
	});
});

describe('SolicitationTable — layout das linhas', () => {
	function renderRows(rows: RequestSummary[]) {
		return render(SolicitationTable, {
			props: {
				page: 1,
				result: { ok: true, data: pageOf(rows) },
				isFetching: false,
				onpagechange: vi.fn()
			}
		});
	}

	it('exibe as colunas na nova ordem, sem a coluna MAPEADOR', () => {
		renderRows([request]);

		const headers = screen.getAllByRole('columnheader').map((th) => th.textContent?.trim());
		expect(headers).toEqual([
			'Detalhes',
			'DATA',
			'SOLICITANTE',
			'TÍTULO/PROTOCOLO',
			'STATUS',
			'RESPONSÁVEL',
			'PRIORIDADE'
		]);
	});

	it('usa o Nome do Processo Atual como fallback quando não há Título Resumido', () => {
		renderRows([{ ...request, demandTitle: undefined }]);

		expect(screen.getByText('Processo fictício')).toBeInTheDocument();
		expect(screen.queryByText('Demanda fictícia')).not.toBeInTheDocument();
	});

	it('mostra e oculta o mapeador pelo chevron sem abrir a solicitação', async () => {
		goto.mockClear();
		renderRows([{ ...request, mappingAssignee: 'Mapeador Fictício' }]);

		const toggle = screen.getByRole('button', {
			name: 'Ver mapeador da solicitação MAAT-8K3P-9X2M'
		});
		expect(toggle).toHaveAttribute('aria-expanded', 'false');
		expect(screen.queryByText('Mapeador Fictício')).not.toBeInTheDocument();

		await fireEvent.click(toggle);
		expect(toggle).toHaveAttribute('aria-expanded', 'true');
		expect(screen.getByText('Mapeador Fictício')).toBeInTheDocument();

		await fireEvent.click(toggle);
		expect(screen.queryByText('Mapeador Fictício')).not.toBeInTheDocument();
		expect(goto).not.toHaveBeenCalled();
	});

	it('indica "Não atribuído" quando não há mapeador', async () => {
		renderRows([request]);

		await fireEvent.click(screen.getByRole('button', { name: /Ver mapeador/ }));
		expect(screen.getByText('Não atribuído')).toBeInTheDocument();
	});

	it('abre a solicitação ao clicar em qualquer ponto da linha', async () => {
		goto.mockClear();
		renderRows([request]);

		await fireEvent.click(screen.getByText('Em triagem'));
		expect(goto).toHaveBeenCalledWith('/protocolo/MAAT-8K3P-9X2M');
	});

	it('abre a solicitação em nova aba com Ctrl/Cmd+clique, sem navegar pela SPA', async () => {
		goto.mockClear();
		const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);
		renderRows([request]);

		await fireEvent.click(screen.getByText('Em triagem'), { ctrlKey: true });
		expect(openSpy).toHaveBeenCalledWith('/protocolo/MAAT-8K3P-9X2M', '_blank', 'noopener');
		expect(goto).not.toHaveBeenCalled();

		openSpy.mockRestore();
	});

	it('não abre a solicitação ao interagir com details/summary do monitoramento', async () => {
		goto.mockClear();
		const monitorada = {
			...request,
			monitoring: {
				isStopped: false,
				isSlaOverdue: false,
				slaClassification: 'em-curso' as const,
				slaState: 'valid' as const,
				requiresAttention: false,
				entryOrder: 1,
				lastActivityAt: '2026-01-15T10:00:00.000Z',
				ageMilliseconds: 3_600_000,
				idleMilliseconds: 60_000
			}
		};
		const { container } = render(SolicitationTable, {
			props: {
				page: 1,
				result: { ok: true, data: pageOf([monitorada]) },
				isFetching: false,
				detailRoute: '/(admin)/fila/[protocolo]',
				showMonitoring: true,
				onpagechange: vi.fn()
			}
		});

		const summary = container.querySelector('summary');
		const details = container.querySelector('details');
		if (!summary || !details) throw new Error('monitoramento ausente');
		await fireEvent.click(summary);
		await fireEvent.click(details);
		expect(goto).not.toHaveBeenCalled();
	});

	it('não abre a solicitação ao clicar no preenchimento da célula de detalhes', async () => {
		goto.mockClear();
		const { container } = renderRows([request]);

		const cell = container.querySelector('td.expand-col');
		if (!cell) throw new Error('célula de detalhes ausente');
		await fireEvent.click(cell);
		expect(goto).not.toHaveBeenCalled();
	});

	it('exibe as iniciais do solicitante quando não há foto', () => {
		renderRows([request]);

		const avatar = screen.getByText('Pessoa Fictícia').closest('.solicitante');
		expect(avatar?.querySelector('img')).toBeNull();
		expect(avatar?.querySelector('.avatar')).toHaveTextContent('PF');
	});

	it('exibe a foto do solicitante quando disponível', () => {
		renderRows([{ ...request, requesterAvatarUrl: '/uploads/avatars/foto.jpg' }]);

		const row = screen.getByText('Pessoa Fictícia').closest('.solicitante');
		expect(row?.querySelector('img')).toHaveAttribute('src', '/uploads/avatars/foto.jpg');
	});
});

describe('SolicitationTable — coluna de ações (RF09)', () => {
	// Mesma forma do snippet usado pelas páginas: uma ação por linha, recebendo
	// a linha (`RequestSummary`) como parâmetro. O Svelte 5 entrega os
	// parâmetros como getters (`Getters<Params>`), por isso `request()`.
	const rowActions = createRawSnippet<[RequestSummary]>((request: () => RequestSummary) => ({
		render: () => `<button>Ação ${request().protocol}</button>`
	}));

	function renderRowsWithActions(rows: RequestSummary[]) {
		return render(SolicitationTable, {
			props: {
				page: 1,
				result: { ok: true, data: pageOf(rows) },
				isFetching: false,
				rowActions,
				onpagechange: vi.fn()
			}
		});
	}

	it('com rowActions: exibe a coluna AÇÕES e renderiza a ação por linha', () => {
		renderRowsWithActions([request]);

		expect(screen.getByRole('columnheader', { name: 'AÇÕES' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: `Ação ${request.protocol}` })).toBeInTheDocument();
	});

	it('não abre a solicitação ao clicar no preenchimento da célula de ações', async () => {
		goto.mockClear();
		const { container } = renderRowsWithActions([request]);

		const cell = container.querySelector('td.actions-col');
		if (!cell) throw new Error('célula de ações ausente');
		await fireEvent.click(cell);
		expect(goto).not.toHaveBeenCalled();
	});

	it('sem rowActions: não há coluna AÇÕES', () => {
		render(SolicitationTable, {
			props: {
				page: 1,
				result: { ok: true, data: pageOf([request]) },
				isFetching: false,
				onpagechange: vi.fn()
			}
		});

		expect(screen.queryByRole('columnheader', { name: 'AÇÕES' })).not.toBeInTheDocument();
	});
});
