import type { DashboardPriorityMetric } from '$lib/types/dashboard';

// Ordem de exibição das prioridades no dashboard: da mais grave para a menos
// grave, com "Não priorizada" por último (filtro e gráfico de prioridade).
export const PRIORITY_SEVERITY_ORDER: Record<DashboardPriorityMetric['label'], number> = {
	Crítica: 0,
	Alta: 1,
	Média: 2,
	Baixa: 3,
	'Não priorizada': 4
};
