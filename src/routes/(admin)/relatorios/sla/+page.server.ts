import { guard } from '$lib/services/access.service';
import { loadSlaReport } from '$lib/services/sla-report.service';
import type { SlaReportQuery } from '$lib/types/sla-report';
import type { PageServerLoad } from './$types';

// RF15 — mesmo acesso do dashboard (Administrador e Gestor/Visualizador).
export const load: PageServerLoad = async ({ fetch, locals, url }) => {
	guard('reports:read', locals.user, url.pathname);

	const filters: SlaReportQuery = {
		from: url.searchParams.get('from') || undefined,
		to: url.searchParams.get('to') || undefined,
		categoryId: url.searchParams.get('categoryId') || undefined,
		priorityId: url.searchParams.get('priorityId') || undefined
	};

	return {
		result: await loadSlaReport(filters, fetch),
		filters
	};
};
