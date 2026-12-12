import { SLA_WEEKDAY_LABELS, type SlaCalendarInterval } from '$lib/types/sla-policy';

// Rótulos de apresentação apenas. O valor gravado na versão continua sendo o
// identificador recebido do backend — nada aqui altera o payload da API.
const TIMEZONE_LABELS: Record<string, string> = {
	'America/Sao_Paulo': 'Horário de Brasília',
	'America/Manaus': 'Horário de Manaus'
};

/**
 * Nunca devolve o identificador técnico do fuso. O backend aceita qualquer
 * texto como fuso (grade livre), então valores não reconhecidos são
 * apresentados de forma genérica em vez de inventar uma lista de opções.
 */
export function formatSlaTimezone(timezone: string | null | undefined): string {
	if (!timezone || timezone.trim() === '') return '—';
	return TIMEZONE_LABELS[timezone] ?? 'Fuso personalizado';
}

/** '09:00:00' ou '09:00' -> '09:00'. Horário de parede, sem conversão de fuso. */
export function formatSlaTime(value: string | null | undefined): string {
	if (!value) return '—';
	const match = /^(\d{1,2}):(\d{2})/.exec(value.trim());
	if (!match) return value;
	return `${match[1].padStart(2, '0')}:${match[2]}`;
}

export interface SlaIntervalGroup {
	weekday: number;
	label: string;
	intervals: SlaCalendarInterval[];
}

/** Agrupa os intervalos por dia da semana mantendo a ordem canônica (1 a 7). */
export function groupSlaIntervals(intervals: SlaCalendarInterval[]): SlaIntervalGroup[] {
	return [1, 2, 3, 4, 5, 6, 7]
		.map((weekday) => ({
			weekday,
			label: SLA_WEEKDAY_LABELS[weekday] ?? String(weekday),
			intervals: intervals.filter((interval) => interval.weekday === weekday)
		}))
		.filter((group) => group.intervals.length > 0);
}

/** Texto curto para um intervalo, ex.: '09:00–12:00'. */
export function formatSlaInterval(interval: SlaCalendarInterval): string {
	return `${formatSlaTime(interval.startTime)}–${formatSlaTime(interval.endTime)}`;
}

/** Resumo compacto do expediente para cartões e detalhes. */
export function summarizeSlaIntervals(intervals: SlaCalendarInterval[]): string {
	const groups = groupSlaIntervals(intervals);
	if (groups.length === 0) return '—';
	return groups
		.map((group) => `${group.label}: ${group.intervals.map(formatSlaInterval).join(', ')}`)
		.join(' · ');
}
