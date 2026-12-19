import { isAuditEntityType } from '$lib/audit/audit-labels';
import { guard } from '$lib/services/access.service';
import { listAuditHistory } from '$lib/services/audit-history.service';
import { parsePageParam, redirectToValidPage } from '$lib/utils/pagination';

import type { AuditHistoryQuery } from '$lib/types/audit';

import type { PageServerLoad } from './$types';

const PAGE_SIZE = 20;

export const load: PageServerLoad = async ({ fetch, locals, url }) => {
	guard('audit:read', locals.user, url.pathname);

	const requestedPage = parsePageParam(url.searchParams.get('page'));
	const rawEntityType = url.searchParams.get('entityType');
	const entityType = rawEntityType && isAuditEntityType(rawEntityType) ? rawEntityType : undefined;

	const order = url.searchParams.get('order');
	const from = url.searchParams.get('from') || undefined;
	let to = url.searchParams.get('to') || undefined;
	// Período invertido (URL editada à mão): ignora o fim em vez de depender do 400 do backend.
	if (from && to && from > to) to = undefined;
	const filters = {
		entityType,
		from,
		to,
		user: url.searchParams.get('user')?.trim() || undefined,
		actionType: url.searchParams.get('actionType')?.trim() || undefined,
		search: url.searchParams.get('search')?.trim() || undefined,
		order: order === 'asc' ? 'asc' : 'desc'
	} satisfies AuditHistoryQuery;

	const result = await listAuditHistory(
		{ ...filters, page: requestedPage, limit: PAGE_SIZE },
		fetch
	);

	if (result.ok) {
		const totalPages = Math.ceil(result.data.total / PAGE_SIZE);
		redirectToValidPage(url, requestedPage, totalPages);
	}

	const page = result.ok ? result.data.page : requestedPage;

	return { result, filters, page, pageSize: PAGE_SIZE };
};
