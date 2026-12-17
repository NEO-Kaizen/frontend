import { getSlaReport, getSlaReportCsv } from '$lib/api/sla-report.api';
import type { FileDownload } from '$lib/types/attachment';
import { ApiError, type Result } from '$lib/types/result';
import {
	SLA_NON_STAGE_MODES,
	SLA_STAGE_KEYS,
	type SlaReportCurrent,
	type SlaReportFileFormat,
	type SlaReportFilterOptions,
	type SlaReportFilters,
	type SlaReportOldestRequest,
	type SlaReportQuery,
	type SlaReportResponse,
	type SlaReportStageRow,
	type SlaReportStatusRow,
	type SlaReportTimeStats
} from '$lib/types/sla-report';
import { parseCsv } from '$lib/utils/csv';
import { readBlobAsText } from '$lib/utils/download';
import { isDuration, isIsoDate, isRecord } from '$lib/utils/validations';
import { buildXlsx, type SpreadsheetCell } from '$lib/utils/xlsx';

// RF15 — Relatório de SLA e gargalos (Fase A). O payload é validado antes de
// chegar à UI: resposta fora do contrato vira erro, nunca números exibidos
// incorretamente. O `status` HTTP segue no erro para a tela escolher o estado
// (ex.: 403 sem "Tentar novamente", 422 junto aos filtros).

const INVALID_PAYLOAD_MESSAGE = 'Dados do relatório de SLA inválidos recebidos do servidor.';
const CONNECTION_MESSAGE = 'Não foi possível conectar ao servidor.';
const MAX_OLDEST_ITEMS = 5;

export async function loadSlaReport(
	query: SlaReportQuery,
	fetchImpl?: typeof fetch
): Promise<Result<SlaReportResponse>> {
	try {
		const data = await getSlaReport(query, fetchImpl);

		if (!isSlaReportResponse(data)) {
			return { ok: false, error: { message: INVALID_PAYLOAD_MESSAGE } };
		}

		return { ok: true, data };
	} catch (error) {
		return {
			ok: false,
			error: toError(error, 'Não foi possível carregar o relatório de SLA.')
		};
	}
}

// O backend só gera o CSV. O XLSX é o mesmo conteúdo convertido no navegador,
// então os dois arquivos sempre trazem as mesmas linhas e colunas.
export async function exportSlaReport(
	query: SlaReportQuery,
	format: SlaReportFileFormat
): Promise<Result<FileDownload>> {
	let csv: FileDownload;
	try {
		csv = await getSlaReportCsv(query);
	} catch (error) {
		return {
			ok: false,
			error: toError(error, 'Não foi possível exportar o relatório de SLA.')
		};
	}

	if (format === 'csv') return { ok: true, data: csv };

	try {
		return { ok: true, data: await convertCsvToXlsx(csv) };
	} catch {
		return { ok: false, error: { message: 'Não foi possível gerar o arquivo XLSX.' } };
	}
}

// ---- CSV → XLSX ----

const XLSX_SHEET_NAME = 'Relatório de SLA';
// Números do CSV do backend: inteiros ou com vírgula decimal ("12,5").
const NUMERIC_CELL = /^-?\d+(,\d+)?$/;
// O backend põe `'` antes de textos que começam com = + - @ para o Excel não
// ler como fórmula. No XLSX o texto já não vira fórmula, então a marca sai.
const FORMULA_GUARD = /^'(?=\s*[=+\-@])/;

async function convertCsvToXlsx(csv: FileDownload): Promise<FileDownload> {
	const rows = parseCsv(await readBlobAsText(csv.blob)).map((row) => row.map(toSpreadsheetCell));

	return {
		blob: buildXlsx(rows, XLSX_SHEET_NAME),
		filename: csv.filename.replace(/\.csv$/i, '') + '.xlsx'
	};
}

function toSpreadsheetCell(value: string): SpreadsheetCell {
	if (value === '') return null;
	if (NUMERIC_CELL.test(value)) return Number(value.replace(',', '.'));
	return value.replace(FORMULA_GUARD, '');
}

// ---- Erros ----

function resolveErrorMessage(error: ApiError, fallback: string): string {
	switch (error.status) {
		case 401:
			return 'Sua sessão expirou. Entre novamente para continuar.';
		case 403:
			return 'Seu perfil não possui permissão para acessar o relatório de SLA.';
		case 400:
		case 422:
			// O contrato prevê 422; o dashboard usa 400 para o mesmo caso, então
			// os dois são tratados igual até o backend confirmar.
			return readValidationMessage(error);
		default:
			return fallback;
	}
}

const INVALID_FIELDS_PREFIX = /^Campos inválidos:\s*/;
const FIELD_PATH_PREFIX = /^[\w.]+\s+—\s+/;

// Mensagem de validação dos filtros para o usuário. O backend manda
// `Campos inválidos: from — <texto>` em `message` e o texto puro em `fields`:
// usa `fields` quando vem e, senão, tira do `message` o prefixo e o nome técnico
// de cada campo.
function readValidationMessage(error: ApiError): string {
	const fieldMessages = Object.values(error.fields ?? {}).filter((message) => message.trim());
	if (fieldMessages.length > 0) return [...new Set(fieldMessages)].join(' ');

	if (!INVALID_FIELDS_PREFIX.test(error.message)) return error.message;

	return error.message
		.replace(INVALID_FIELDS_PREFIX, '')
		.split('; ')
		.map((part) => part.replace(FIELD_PATH_PREFIX, ''))
		.join(' ');
}

function toError(error: unknown, fallback: string): { status?: number; message: string } {
	if (error instanceof ApiError) {
		return { status: error.status, message: resolveErrorMessage(error, fallback) };
	}

	return { message: CONNECTION_MESSAGE };
}

// ---- Validação do payload ----

function isCount(value: unknown): value is number {
	return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isPositiveId(value: unknown): value is number {
	return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function isNullableDuration(value: unknown): value is number | null {
	return value === null || isDuration(value);
}

function isNullableDate(value: unknown): value is string | null {
	return value === null || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

function isTimeStats(value: unknown): value is SlaReportTimeStats {
	if (!isRecord(value) || !isCount(value.completedCount)) return false;
	if (!isNullableDuration(value.averageMs) || !isNullableDuration(value.p90Ms)) return false;

	// Sem solicitações concluídas não há média nem p90.
	const hasValues = value.averageMs !== null && value.p90Ms !== null;
	return value.completedCount === 0 ? !hasValues : hasValues;
}

function isOldestRequest(value: unknown): value is SlaReportOldestRequest {
	return (
		isRecord(value) &&
		typeof value.protocol === 'string' &&
		isPositiveId(value.statusId) &&
		typeof value.statusName === 'string' &&
		isIsoDate(value.enteredAt) &&
		isDuration(value.ageMs)
	);
}

function isCurrent(value: unknown): value is SlaReportCurrent {
	return (
		isRecord(value) &&
		isCount(value.count) &&
		isNullableDuration(value.averageAgeMs) &&
		Array.isArray(value.oldest) &&
		value.oldest.length <= Math.min(value.count, MAX_OLDEST_ITEMS) &&
		value.oldest.every(isOldestRequest)
	);
}

function isStageRow(value: unknown): value is SlaReportStageRow {
	if (!isRecord(value) || value.sla !== null) return false;
	if (!isTimeStats(value.timeStats) || !isCurrent(value.current)) return false;

	const { stageId, stageKey, nextStageId } = value;
	if (typeof stageId !== 'number' || !Number.isInteger(stageId)) return false;
	if (stageId < 1 || stageId > SLA_STAGE_KEYS.length) return false;

	// ID e chave precisam apontar para a mesma etapa do catálogo fixo.
	if (SLA_STAGE_KEYS[stageId - 1] !== stageKey) return false;

	// O destino só existe na distribuição.
	return stageKey === 'assignment' ? nextStageId === 2 || nextStageId === 3 : nextStageId === null;
}

function isStatusRow(value: unknown): value is SlaReportStatusRow {
	return (
		isRecord(value) &&
		isPositiveId(value.statusId) &&
		typeof value.statusName === 'string' &&
		(SLA_NON_STAGE_MODES as readonly unknown[]).includes(value.slaMode) &&
		isTimeStats(value.timeStats) &&
		isCurrent(value.current)
	);
}

function isFilters(value: unknown): value is SlaReportFilters {
	return (
		isRecord(value) &&
		isNullableDate(value.from) &&
		isNullableDate(value.to) &&
		(value.categoryId === null || isPositiveId(value.categoryId)) &&
		(value.priorityId === null ||
			value.priorityId === 'unassigned' ||
			isPositiveId(value.priorityId))
	);
}

function isOption(value: unknown, labelKey: 'name' | 'label'): boolean {
	return isRecord(value) && isPositiveId(value.id) && typeof value[labelKey] === 'string';
}

function isFilterOptions(value: unknown): value is SlaReportFilterOptions {
	return (
		isRecord(value) &&
		Array.isArray(value.categories) &&
		value.categories.every((option) => isOption(option, 'name')) &&
		Array.isArray(value.priorities) &&
		value.priorities.every((option) => isOption(option, 'label'))
	);
}

function isSlaReportResponse(value: unknown): value is SlaReportResponse {
	return (
		isRecord(value) &&
		isIsoDate(value.calculatedAt) &&
		(value.timeBasis === 'calendar' || value.timeBasis === 'business') &&
		isFilters(value.filters) &&
		isFilterOptions(value.filterOptions) &&
		isRecord(value.population) &&
		isCount(value.population.requestCount) &&
		isCount(value.population.unreconstructableCount) &&
		Array.isArray(value.stages) &&
		value.stages.every(isStageRow) &&
		Array.isArray(value.nonStageStatuses) &&
		value.nonStageStatuses.every(isStatusRow) &&
		value.sla === null &&
		hasUniqueRowKeys(value.stages, value.nonStageStatuses)
	);
}

// As linhas e os protocolos são chaves dos `{#each}` da tela: duplicados
// quebrariam a renderização, então o payload é recusado.
function isUnique(values: Array<string | number>): boolean {
	return new Set(values).size === values.length;
}

function hasUniqueRowKeys(stages: SlaReportStageRow[], statuses: SlaReportStatusRow[]): boolean {
	const rows = [...stages, ...statuses];

	return (
		isUnique(stages.map((row) => `${row.stageId}-${row.nextStageId}`)) &&
		isUnique(statuses.map((row) => row.statusId)) &&
		rows.every((row) => isUnique(row.current.oldest.map((item) => item.protocol)))
	);
}
