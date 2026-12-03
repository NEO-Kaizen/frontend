import type { DashboardGranularity } from '$lib/types/dashboard';
import { formatDuration } from '$lib/utils/durations';

// Formatação dos indicadores do dashboard (RF03) — apenas exibição. `null`
// significa "sem base de cálculo" (ou SLA não configurado) e é exibido como
// EMPTY_VALUE, nunca como zero.

export const EMPTY_VALUE = '—';

const MONTH_ABBREVIATIONS = [
	'jan',
	'fev',
	'mar',
	'abr',
	'mai',
	'jun',
	'jul',
	'ago',
	'set',
	'out',
	'nov',
	'dez'
];

const GRANULARITY_LABELS: Record<DashboardGranularity, string> = {
	day: 'por dia',
	week: 'por semana',
	month: 'por mês'
};

const countFormatter = new Intl.NumberFormat('pt-BR');
const rateFormatter = new Intl.NumberFormat('pt-BR', {
	style: 'percent',
	maximumFractionDigits: 1
});

// 1234 → "1.234".
export function formatCount(value: number | null): string {
	return value === null ? EMPTY_VALUE : countFormatter.format(value);
}

// Taxa entre 0 e 1 → "82,1%".
export function formatRate(rate: number | null): string {
	return rate === null ? EMPTY_VALUE : rateFormatter.format(rate);
}

// Milissegundos → "2 d 3 h 15 min" (mesmo formato do tempo por status); `null` → EMPTY_VALUE.
// Usado para médias e também para limites configurados (janela de SLA, inatividade).
export function formatOptionalDuration(milliseconds: number | null): string {
	return milliseconds === null ? EMPTY_VALUE : formatDuration(milliseconds);
}

// Rótulo curto do eixo das séries temporais:
// dia/semana `YYYY-MM-DD` → "05/10"; mês `YYYY-MM` → "out/2026".
// Valor fora do formato é exibido como veio, em vez de quebrar o gráfico.
export function formatPeriodLabel(period: string, granularity: DashboardGranularity): string {
	const [year, month, day] = period.split('-');
	const monthIndex = Number(month) - 1;

	if (granularity === 'month') {
		const abbreviation = MONTH_ABBREVIATIONS[monthIndex];
		return abbreviation && year ? `${abbreviation}/${year}` : period;
	}

	return day && month ? `${day}/${month}` : period;
}

// Período efetivo dos indicadores (ISO UTC) → "01/10/2026 a 31/10/2026".
// Usa a data UTC, como o backend: no fuso local, 00:00Z cairia no dia anterior.
export function formatPeriodRange(startAt: string, endAt: string): string {
	return `${formatUtcDate(startAt)} a ${formatUtcDate(endAt)}`;
}

function formatUtcDate(isoDate: string): string {
	const [year, month, day] = isoDate.slice(0, 10).split('-');
	return `${day}/${month}/${year}`;
}

// Complemento de títulos e descrições: "por dia", "por semana" ou "por mês".
export function formatGranularityLabel(granularity: DashboardGranularity): string {
	return GRANULARITY_LABELS[granularity];
}
