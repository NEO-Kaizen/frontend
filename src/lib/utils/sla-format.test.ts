import { describe, expect, it } from 'vitest';
import { formatNumericDate, formatNumericDateTime } from './dates';
import {
	formatSlaInterval,
	formatSlaTime,
	formatSlaTimezone,
	groupSlaIntervals,
	summarizeSlaIntervals
} from './sla-format';
import type { SlaCalendarInterval } from '$lib/types/sla-policy';

const INTERVALS: SlaCalendarInterval[] = [
	{ weekday: 5, startTime: '09:00:00', endTime: '12:00:00' },
	{ weekday: 1, startTime: '09:00:00', endTime: '12:00:00' },
	{ weekday: 1, startTime: '13:00:00', endTime: '18:00:00' }
];

function localDateTime(iso: string): string {
	const date = new Date(iso);
	const pad = (value: number) => String(value).padStart(2, '0');
	return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

describe('formatos numéricos de data e hora', () => {
	it('converte datas sem horário para DD/MM/AAAA sem deslocar o dia', () => {
		expect(formatNumericDate('2026-12-12')).toBe('12/12/2026');
		expect(formatNumericDate('2026-01-01')).toBe('01/01/2026');
	});

	it('formata timestamps em DD/MM/AAAA HH:mm no horário local', () => {
		const iso = '2026-12-12T17:34:15.140Z';
		expect(formatNumericDateTime(iso)).toBe(localDateTime(iso));
		expect(formatNumericDateTime(iso)).toMatch(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
	});

	it('usa um marcador para valores ausentes ou inválidos', () => {
		expect(formatNumericDate(null)).toBe('—');
		expect(formatNumericDateTime('não é data')).toBe('—');
	});
});

describe('formatação de dados de SLA', () => {
	it('remove segundos dos horários sem converter o fuso', () => {
		expect(formatSlaTime('09:00:00')).toBe('09:00');
		expect(formatSlaTime('13:00')).toBe('13:00');
		expect(formatSlaTime('')).toBe('—');
	});

	it('nunca expõe identificadores técnicos de fuso', () => {
		expect(formatSlaTimezone('America/Sao_Paulo')).toBe('Horário de Brasília');
		expect(formatSlaTimezone('America/Manaus')).toBe('Horário de Manaus');
		expect(formatSlaTimezone('Europe/London')).toBe('Fuso personalizado');
		expect(formatSlaTimezone('America/Sao_Paulo')).not.toContain('/');
		expect(formatSlaTimezone(null)).toBe('—');
	});

	it('agrupa intervalos por dia mantendo a ordem canônica', () => {
		const groups = groupSlaIntervals(INTERVALS);
		expect(groups.map((group) => group.weekday)).toEqual([1, 5]);
		expect(groups[0].intervals).toHaveLength(2);
		expect(formatSlaInterval(INTERVALS[0])).toBe('09:00–12:00');
	});

	it('resume o expediente em texto legível', () => {
		expect(summarizeSlaIntervals(INTERVALS)).toBe(
			'Segunda-feira: 09:00–12:00, 13:00–18:00 · Sexta-feira: 09:00–12:00'
		);
		expect(summarizeSlaIntervals([])).toBe('—');
	});
});
