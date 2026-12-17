import type { MonitoringFilter, QueueMetricsResponse } from '../types/queue';
import type { MetricItem } from '../types/metrics';

const filters: { value: MonitoringFilter; label: string }[] = [
	{ value: 'stopped', label: 'Paradas' },
	{ value: 'overdue', label: 'SLA em atraso' },
	{ value: 'attention', label: 'Requerem atenção' },
	{ value: 'indeterminate', label: 'SLA indeterminado' }
];
export const monitoringOptions = [{ value: 'all', label: 'Todos' }, ...filters];

export function parseMonitoring(value: string | null) {
	return filters.find((option) => option.value === value)?.value;
}

export function monitoringMetrics(data: QueueMetricsResponse): MetricItem[] {
	const items: MetricItem[] = [
		{ label: 'Paradas', value: data.stoppedRequests ?? '', tone: 'orange', iconName: 'pending' },
		{
			label: 'SLA em atraso',
			value: data.slaOverdueRequests ?? '',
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
			label: 'Requerem atenção',
			value: data.attentionRequests ?? '',
			tone: 'orange',
			iconName: 'priority'
		}
	];
	return items.filter(
		({ value }) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
	);
}

export function slaLabel(overdue: boolean | null): string {
	if (overdue === true) return 'SLA em atraso';
	if (overdue === false) return 'SLA sem atraso';
	return 'SLA indeterminado';
}

/**
 * Sinal curto para a linha. `no-limite` só aparece quando o backend publica a
 * classificação original do motor; nunca é inferido de percentual ou tempo.
 */
export function slaStateLabel(signal: {
	isSlaOverdue: boolean | null;
	slaClassification?: string | null;
}): string {
	if (signal.isSlaOverdue === true) return 'SLA em atraso';
	if (signal.slaClassification === 'no-limite') return 'SLA no limite';
	if (signal.isSlaOverdue === false) return 'SLA sem atraso';
	return 'SLA indeterminado';
}

export type SlaVisualState = 'ok' | 'overdue' | 'limit' | 'unknown';

/** Estado apenas para tom visual; o texto continua obrigatório. */
export function slaVisualState(signal: {
	isSlaOverdue: boolean | null;
	slaClassification?: string | null;
}): SlaVisualState {
	if (signal.isSlaOverdue === true) return 'overdue';
	if (signal.slaClassification === 'no-limite') return 'limit';
	if (signal.isSlaOverdue === false) return 'ok';
	return 'unknown';
}

/** Capacidade do monitoramento RF01 atestada pela própria resposta do backend. */
export function hasSlaMonitoring(data: QueueMetricsResponse): boolean {
	return (
		typeof data.stoppedRequests === 'number' &&
		typeof data.slaOverdueRequests === 'number' &&
		typeof data.slaIndeterminateRequests === 'number' &&
		typeof data.attentionRequests === 'number'
	);
}

export function formatDuration(ms: number): string {
	if (!Number.isSafeInteger(ms) || ms < 0) return '—';
	if (ms < 60000) return ms === 0 ? '0 min' : '< 1 min';
	const minutes = Math.floor(ms / 60000);
	return minutes < 60
		? minutes + ' min'
		: Math.floor(minutes / 60) + ' h ' + (minutes % 60) + ' min';
}
