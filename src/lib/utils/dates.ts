function parseIsoDate(isoString: string): Date {
	if (/^\d{4}-\d{2}-\d{2}$/.test(isoString)) {
		return new Date(`${isoString}T00:00:00`);
	}
	return new Date(isoString);
}

export function formatDate(isoString: string | null): string {
	if (!isoString) return 'N/A';
	const date = parseIsoDate(isoString);
	if (Number.isNaN(date.getTime())) return 'N/A';
	return date.toLocaleDateString('pt-BR', {
		day: '2-digit',
		month: 'long',
		year: 'numeric'
	});
}

export function formatDateTime(isoString: string | null): string {
	if (!isoString) return 'N/A';
	const date = parseIsoDate(isoString);
	if (Number.isNaN(date.getTime())) return 'N/A';
	return date.toLocaleDateString('pt-BR', {
		day: '2-digit',
		month: 'long',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit'
	});
}

export function formatShortDate(isoString: string | null): string {
	if (!isoString) return 'N/A';
	const date = parseIsoDate(isoString);
	if (Number.isNaN(date.getTime())) return 'N/A';
	return date.toLocaleDateString('pt-BR');
}

export function formatShortTime(isoString: string | null): string {
	if (!isoString) return 'N/A';
	const date = parseIsoDate(isoString);
	if (Number.isNaN(date.getTime())) return 'N/A';
	return date.toLocaleTimeString('pt-BR', {
		hour: '2-digit',
		minute: '2-digit'
	});
}

function parseNumericDate(isoString: string | null): Date | null {
	if (!isoString) return null;
	const date = parseIsoDate(isoString);
	return Number.isNaN(date.getTime()) ? null : date;
}

function twoDigits(value: number): string {
	return String(value).padStart(2, '0');
}

/**
 * DD/MM/AAAA no horário local. Datas sem horário são lidas à meia-noite local,
 * preservando o dia civil recebido; timestamps são convertidos para o horário
 * local da mesma forma que `formatDateTime`.
 */
function formatNumericDateParts(date: Date): string {
	return `${twoDigits(date.getDate())}/${twoDigits(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export function formatNumericDate(isoString: string | null): string {
	const date = parseNumericDate(isoString);
	if (!date) return '—';
	return formatNumericDateParts(date);
}

/** DD/MM/AAAA HH:mm (24 horas) no horário local. */
export function formatNumericDateTime(isoString: string | null): string {
	const date = parseNumericDate(isoString);
	if (!date) return '—';
	return `${formatNumericDateParts(date)} ${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`;
}
