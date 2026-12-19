import { guard } from '$lib/services/access.service';
import { loadSlaReport } from '$lib/services/sla-report.service';
import type { SlaReportFilterOptions, SlaReportQuery } from '$lib/types/sla-report';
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

	const result = await loadSlaReport(filters, fetch);

	return {
		result,
		filters,
		filterOptions: result.ok
			? result.data.filterOptions
			: isInvalidFilter(result.error.status)
				? await loadFilterOptions(fetch)
				: null
	};
};

function isInvalidFilter(status: number | undefined): boolean {
	return status === 400 || status === 422;
}

// Com filtro inválido o relatório não volta, e com ele as opções dos selects.
// Elas vêm do relatório sem filtros, para o usuário corrigir só o que está
// errado, sem precisar limpar tudo.
async function loadFilterOptions(fetchImpl: typeof fetch): Promise<SlaReportFilterOptions | null> {
	const result = await loadSlaReport({}, fetchImpl);
	return result.ok ? result.data.filterOptions : null;
}
