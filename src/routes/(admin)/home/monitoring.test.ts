import { render } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import HomePage from './+page.svelte';
import SolicitationTable from '$lib/components/tables/SolicitationTable.svelte';
import type { PaginatedResponse, RequestSummary } from '$lib/types/request';

vi.mock('$env/dynamic/public', () => ({
	env: { PUBLIC_API_URL: 'http://localhost:3000' }
}));

vi.mock('$app/state', () => ({
	page: {
		data: { portalConfig: { statuses: [] }, user: null },
		url: new URL('http://localhost/')
	}
}));

vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll: vi.fn() }));

vi.mock('$app/paths', () => ({
	resolve: (_route: string, params?: Record<string, string>) =>
		params?.protocolo ? `/protocolo/${params.protocolo}` : '/'
}));

vi.mock('$lib/utils/api-assets', () => ({
	resolveApiAssetUrl: (url?: string | null) => url ?? null
}));

vi.mock('$lib/services/request.service', () => ({ listQueueRequests: vi.fn() }));

vi.mock('$lib/services/access.service', () => ({
	can: vi.fn(() => false),
	canExportInternalPdf: vi.fn(() => false)
}));

const request: RequestSummary & { monitoring?: unknown } = {
	protocol: 'MAAT-8K3P-9X2M',
	createdAt: '2026-01-15T10:00:00.000Z',
	demandTitle: 'Demanda fictícia',
	processName: 'Processo fictício',
	priority: 'Média',
	status: 'Em triagem',
	assignee: null,
	requesterName: 'Pessoa Fictícia',
	mappingAssignee: null,
	requesterAvatarUrl: null,
	monitoring: {
		isStopped: false,
		isSlaOverdue: false,
		slaClassification: 'em-curso',
		slaState: 'valid',
		requiresAttention: false,
		entryOrder: 1,
		lastActivityAt: '2026-01-15T10:00:00.000Z',
		ageMilliseconds: 3_600_000,
		idleMilliseconds: 60_000
	}
};

const paged: PaginatedResponse<RequestSummary> = {
	data: [request],
	page: 1,
	pageSize: 5,
	total: 1,
	totalPages: 1
};

describe('RF01 — monitoramento restrito à fila centralizada', () => {
	it('Home administrativa não exibe os sinais de monitoramento RF01', () => {
		const { container } = render(HomePage, {
			props: {
				data: {
					page: 1,
					pageSize: 5,
					assigneeId: '',
					portalConfig: { platformName: 'MAAT', statuses: [] },
					user: { id: 1, name: 'Pessoa Fictícia', permissions: [] },
					result: { ok: true, data: paged }
				}
			} as never
		});

		expect(container.querySelector('.sla-monitoring')).toBeNull();
		expect(container.textContent).toContain('Demanda fictícia');
	});

	it('fila centralizada preserva os sinais de monitoramento RF01', () => {
		const { container } = render(SolicitationTable, {
			props: {
				page: 1,
				result: { ok: true, data: paged },
				isFetching: false,
				showMonitoring: true,
				detailRoute: '/(admin)/fila/[protocolo]',
				onpagechange: vi.fn()
			}
		});

		expect(container.querySelector('.sla-monitoring')).not.toBeNull();
	});
});
