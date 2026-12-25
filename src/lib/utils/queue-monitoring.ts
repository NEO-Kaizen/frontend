import type { MonitoringFilter, QueueMetricsResponse, SlaReasonCode } from '../types/queue';
import type { MetricItem } from '../types/metrics';

const filters: { value: MonitoringFilter; label: string }[] = [
	{ value: 'stopped', label: 'Paradas' },
	{ value: 'overdue', label: 'Atrasadas' },
	{ value: 'indeterminate', label: 'SLA indeterminado' }
];
export const monitoringOptions = [
	{ value: 'all', label: 'Todos' },
	...filters.filter(({ value }) => value !== 'indeterminate')
];

export function parseMonitoring(value: string | null) {
	return filters.find((option) => option.value === value)?.value;
}

export function monitoringMetrics(data: QueueMetricsResponse): MetricItem[] {
	const items: MetricItem[] = [
		{ label: 'Paradas', value: data.stoppedRequests ?? '', tone: 'orange', iconName: 'pending' },
		{
			label: 'Atrasadas',
			// `null` é indisponibilidade, nunca zero.
			value: data.overdueRequests === null ? 'Indisponível' : (data.overdueRequests ?? ''),
			tone: 'danger',
			iconName: 'priority'
		},
		{
			label: 'SLA indeterminado',
			value: data.slaIndeterminateRequests ?? '',
			tone: 'neutral',
			iconName: 'pending'
		},
		{
			label: 'SLA indisponível',
			value: data.slaUnavailableRequests ?? '',
			tone: 'neutral',
			iconName: 'pending'
		}
	];
	return items.filter(
		({ value }) =>
			value === 'Indisponível' ||
			(typeof value === 'number' && Number.isSafeInteger(value) && value >= 0)
	);
}

export const monitoringReasonLabels: Record<SlaReasonCode, string> = {
	'sem-avaliacao': 'A avaliação do prazo ainda não está disponível.',
	'sem-prioridade': 'Sem prioridade definida, não é possível calcular o prazo.',
	'aguardando-publicacao': 'Avaliação concluída. Aguardando publicação.',
	'politica-inaplicavel': 'Não há política de prazos aplicável a este ciclo.',
	'configuracao-incompleta': 'Configuração de prazos incompleta para a etapa atual.',
	'historico-insuficiente': 'Histórico operacional insuficiente para calcular o prazo.',
	'informacao-insuficiente': 'Informações insuficientes para calcular o prazo.',
	'nao-classificado': 'Prazo não classificado. Motivo não detalhado.'
};

export function slaLabel(
	overdue: boolean | null,
	state?: 'valid' | 'indeterminate' | 'unavailable'
): string {
	if (state === 'unavailable') return 'Monitoramento indisponível';
	if (state === 'indeterminate') return 'Prazo indeterminado';
	if (overdue === true) return 'Atrasada';
	if (overdue === false) return 'No prazo';
	return 'Prazo indeterminado';
}

/**
 * Sinal curto para a linha. `no-limite` só aparece quando o backend publica a
 * classificação original do motor; nunca é inferido de percentual ou tempo.
 */
export function slaStateLabel(signal: {
	isSlaOverdue: boolean | null;
	slaClassification?: string | null;
	slaState?: 'valid' | 'indeterminate' | 'unavailable';
}): string {
	const visualState = slaVisualState(signal);
	if (visualState === 'limit') return 'No limite';
	if (visualState === 'ok' && signal.slaClassification === 'cumprido') return 'Prazo cumprido';
	return slaLabel(signal.isSlaOverdue, signal.slaState);
}

export type SlaVisualState = 'ok' | 'overdue' | 'limit' | 'unknown' | 'unavailable';

/** Estado apenas para tom visual; o texto continua obrigatório. */
export function slaVisualState(signal: {
	isSlaOverdue: boolean | null;
	slaClassification?: string | null;
	slaState?: 'valid' | 'indeterminate' | 'unavailable';
}): SlaVisualState {
	if (signal.slaState === 'unavailable') return 'unavailable';
	if (signal.slaState === 'indeterminate') return 'unknown';
	if (signal.isSlaOverdue === true) return 'overdue';
	if (signal.slaClassification === 'no-limite') return 'limit';
	if (signal.isSlaOverdue === false) return 'ok';
	return 'unknown';
}

/** Capacidade do monitoramento RF01 atestada pela própria resposta do backend. */
export function hasSlaMonitoring(data: QueueMetricsResponse): boolean {
	return (
		typeof data.stoppedRequests === 'number' &&
		typeof data.slaIndeterminateRequests === 'number' &&
		(data.overdueRequests === null || typeof data.overdueRequests === 'number')
	);
}

// A formatação de duração é a mesma do RF13; não há regra de SLA nela.
export { formatDuration } from './durations';
