import { beforeEach, describe, expect, it, vi } from 'vitest';

const listAuditHistory = vi.fn();

vi.mock('$lib/services/access.service', () => ({ guard: vi.fn() }));
vi.mock('$lib/services/audit-history.service', () => ({
	listAuditHistory: (...args: unknown[]) => listAuditHistory(...args)
}));

import { load } from './+page.server';

function run(search: string) {
	const url = new URL(`http://localhost/historico-de-logs${search}`);
	return (load as (event: unknown) => Promise<{ filters: Record<string, unknown> }>)({
		fetch,
		locals: { user: { id: 1 } },
		url
	});
}

describe('historico-de-logs load', () => {
	beforeEach(() => {
		listAuditHistory.mockReset();
		listAuditHistory.mockResolvedValue({
			ok: true,
			data: { items: [], total: 0, page: 1, limit: 20, actors: [] }
		});
	});

	it('repassa o período válido ao serviço', async () => {
		const { filters } = await run('?from=2026-12-01&to=2026-12-10');
		expect(filters).toMatchObject({ from: '2026-12-01', to: '2026-12-10' });
	});

	it('ignora o fim quando o período está invertido', async () => {
		const { filters } = await run('?from=2026-12-10&to=2026-12-01');
		expect(filters.from).toBe('2026-12-10');
		expect(filters.to).toBeUndefined();
		expect(listAuditHistory.mock.calls[0]?.[0]).not.toHaveProperty('to', '2026-12-01');
	});
});
