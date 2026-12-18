import { getSlaStageLabel, SLA_NON_STAGE_MODE_LABELS } from '$lib/constants/sla-report';
import type { FileDownload } from '$lib/types/attachment';
import { ApiError } from '$lib/types/result';
import type {
	SlaReportCurrent,
	SlaReportFilters,
	SlaReportQuery,
	SlaReportResponse,
	SlaReportStageRow,
	SlaReportStatusRow,
	SlaReportTimeStats
} from '$lib/types/sla-report';

// Mock do RF15 com dados fictícios. Reproduz as regras do contrato que a tela
// precisa demonstrar:
// - o período altera o tempo por etapa (`timeStats`), nunca o acúmulo (`current`);
// - categoria e prioridade alteram os dois;
// - `to` anterior a 2026 simula um período sem solicitações criadas;
// - a categoria 5 não tem solicitações (tudo vazio);
// - query inválida responde 422, como o backend.

const HOUR_MS = 3_600_000;
const MOCK_CALCULATED_AT = '2026-12-06T14:00:00.000Z';
const NO_DATA_BEFORE = '2026-01-01';
const EMPTY_CATEGORY_ID = '5';
const PERIOD_FACTOR = 0.6;
const SEGMENT_FACTOR = 0.5;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const FILTER_OPTIONS: SlaReportResponse['filterOptions'] = {
	categories: [
		{ id: 1, name: 'Automação' },
		{ id: 2, name: 'Melhoria de processo' },
		{ id: 4, name: 'Dashboard ou relatório' },
		{ id: 5, name: 'Análise de dados' }
	],
	priorities: [
		{ id: 1, label: 'Baixa' },
		{ id: 2, label: 'Média' },
		{ id: 3, label: 'Alta' },
		{ id: 4, label: 'Crítica' }
	]
};

function stats(completedCount: number, averageHours: number, p90Hours: number): SlaReportTimeStats {
	return {
		completedCount,
		averageMs: averageHours * HOUR_MS,
		p90Ms: p90Hours * HOUR_MS
	};
}

const EMPTY_STATS: SlaReportTimeStats = { completedCount: 0, averageMs: null, p90Ms: null };
const EMPTY_CURRENT: SlaReportCurrent = { count: 0, averageAgeMs: null, oldest: [] };

function oldest(sequence: number, statusId: number, statusName: string, ageHours: number) {
	const ageMs = ageHours * HOUR_MS;

	return {
		protocol: `MAAT-DEMO-${String(sequence).padStart(4, '0')}`,
		statusId,
		statusName,
		enteredAt: new Date(Date.parse(MOCK_CALCULATED_AT) - ageMs).toISOString(),
		ageMs
	};
}

function current(
	count: number,
	averageAgeHours: number,
	items: SlaReportCurrent['oldest']
): SlaReportCurrent {
	return { count, averageAgeMs: averageAgeHours * HOUR_MS, oldest: items };
}

// Mapeamento é o gargalo evidente: mais solicitações paradas e as mais antigas.
const BASE_STAGES: SlaReportStageRow[] = [
	{
		stageId: 1,
		stageKey: 'assignment',
		nextStageId: 2,
		timeStats: stats(38, 3, 9),
		current: current(2, 5, [
			oldest(101, 1, 'Solicitação enviada', 7),
			oldest(102, 2, 'Aguardando triagem', 3)
		]),
		sla: null
	},
	{
		stageId: 1,
		stageKey: 'assignment',
		nextStageId: 3,
		timeStats: stats(21, 20, 52),
		current: current(4, 30, [
			oldest(103, 5, 'Aguardando mapeamento', 72),
			oldest(104, 5, 'Aguardando mapeamento', 30),
			oldest(105, 5, 'Aguardando mapeamento', 12)
		]),
		sla: null
	},
	{
		stageId: 2,
		stageKey: 'triage',
		nextStageId: null,
		timeStats: stats(34, 26, 70),
		current: current(5, 40, [
			oldest(106, 3, 'Em triagem', 120),
			oldest(107, 3, 'Em triagem', 50),
			oldest(108, 3, 'Em triagem', 20)
		]),
		sla: null
	},
	{
		stageId: 3,
		stageKey: 'mapping',
		nextStageId: null,
		timeStats: stats(17, 96, 240),
		current: current(11, 150, [
			oldest(109, 8, 'Em análise de viabilidade', 410),
			oldest(110, 7, 'Em mapeamento', 330),
			oldest(111, 6, 'Mapeamento agendado', 260),
			oldest(112, 7, 'Em mapeamento', 190),
			oldest(113, 7, 'Em mapeamento', 140)
		]),
		sla: null
	},
	{
		stageId: 4,
		stageKey: 'development',
		nextStageId: null,
		timeStats: stats(6, 180, 300),
		current: { ...EMPTY_CURRENT },
		sla: null
	},
	{
		stageId: 5,
		stageKey: 'homologation',
		nextStageId: null,
		timeStats: { ...EMPTY_STATS },
		current: current(1, 16, [oldest(114, 15, 'Em homologação', 16)]),
		sla: null
	}
];

const BASE_NON_STAGE_STATUSES: SlaReportStatusRow[] = [
	{
		statusId: 4,
		statusName: 'Pendente de informações',
		slaMode: 'pause',
		timeStats: stats(9, 30, 80),
		current: current(3, 45, [
			oldest(115, 4, 'Pendente de informações', 100),
			oldest(116, 4, 'Pendente de informações', 25)
		])
	},
	{
		statusId: 9,
		statusName: 'Elegível',
		slaMode: 'close_cycle_wait',
		timeStats: stats(12, 60, 150),
		current: current(4, 90, [oldest(117, 9, 'Elegível', 200)])
	},
	{
		statusId: 11,
		statusName: 'Priorizado',
		slaMode: 'wait',
		timeStats: stats(5, 120, 210),
		current: current(2, 70, [oldest(118, 11, 'Priorizado', 110)])
	},
	{
		statusId: 12,
		statusName: 'Backlog',
		slaMode: 'close_cycle_wait',
		timeStats: stats(3, 170, 240),
		current: current(9, 260, [
			oldest(119, 12, 'Backlog', 600),
			oldest(120, 12, 'Backlog', 450),
			oldest(121, 12, 'Backlog', 300)
		])
	},
	{
		statusId: 10,
		statusName: 'Não elegível',
		slaMode: 'close_cycle',
		timeStats: stats(4, 8, 20),
		current: { ...EMPTY_CURRENT }
	},
	{
		statusId: 13,
		statusName: 'Direcionado para outra área',
		slaMode: 'close_cycle',
		timeStats: { ...EMPTY_STATS },
		current: current(1, 40, [oldest(122, 13, 'Direcionado para outra área', 40)])
	}
];

const BASE_POPULATION = 64;

function scaleCount(value: number, factor: number): number {
	return Math.round(value * factor);
}

function scaleStats(value: SlaReportTimeStats, factor: number): SlaReportTimeStats {
	const completedCount = scaleCount(value.completedCount, factor);
	return completedCount > 0 ? { ...value, completedCount } : { ...EMPTY_STATS };
}

function scaleCurrent(value: SlaReportCurrent, factor: number): SlaReportCurrent {
	const count = scaleCount(value.count, factor);
	if (count === 0) return { ...EMPTY_CURRENT };

	return { ...value, count, oldest: value.oldest.slice(0, count) };
}

function validateQuery(query: SlaReportQuery): void {
	const today = new Date().toISOString().slice(0, 10);

	for (const key of ['from', 'to'] as const) {
		const value = query[key];
		if (value && !DATE_PATTERN.test(value)) {
			throw new ApiError(422, 'Data inválida — use o formato AAAA-MM-DD.');
		}
	}

	if (query.from && query.to && query.from > query.to) {
		throw new ApiError(422, 'A data inicial não pode ser posterior à data final.');
	}

	if (query.from && query.from > today) {
		throw new ApiError(422, 'A data inicial não pode estar no futuro.');
	}
}

function parseId(value: string | undefined): number | null {
	if (!value) return null;
	const id = Number(value);
	return Number.isInteger(id) && id > 0 ? id : null;
}

function toFilters(query: SlaReportQuery): SlaReportFilters {
	return {
		from: query.from ?? null,
		to: query.to ?? null,
		categoryId: parseId(query.categoryId),
		priorityId: query.priorityId === 'unassigned' ? 'unassigned' : parseId(query.priorityId)
	};
}

function buildReport(query: SlaReportQuery): SlaReportResponse {
	validateQuery(query);

	const isEmptySegment = query.categoryId === EMPTY_CATEGORY_ID;
	const isEmptyPeriod = Boolean(query.to && query.to < NO_DATA_BEFORE);
	const segmentFactor = isEmptySegment
		? 0
		: query.categoryId || query.priorityId
			? SEGMENT_FACTOR
			: 1;
	const periodFactor = isEmptyPeriod ? 0 : query.from || query.to ? PERIOD_FACTOR : 1;
	const statsFactor = segmentFactor * periodFactor;

	return {
		calculatedAt: MOCK_CALCULATED_AT,
		timeBasis: 'calendar',
		filters: toFilters(query),
		filterOptions: FILTER_OPTIONS,
		population: {
			requestCount: scaleCount(BASE_POPULATION, statsFactor),
			unreconstructableCount: statsFactor > 0 ? 1 : 0
		},
		stages: BASE_STAGES.map((row) => ({
			...row,
			timeStats: scaleStats(row.timeStats, statsFactor),
			current: scaleCurrent(row.current, segmentFactor)
		})),
		nonStageStatuses: BASE_NON_STAGE_STATUSES.map((row) => ({
			...row,
			timeStats: scaleStats(row.timeStats, statsFactor),
			current: scaleCurrent(row.current, segmentFactor)
		})),
		sla: null
	};
}

export function getSlaReportMock(query: SlaReportQuery): Promise<SlaReportResponse> {
	try {
		return Promise.resolve(buildReport(query));
	} catch (error) {
		return Promise.reject(error);
	}
}

// ---- Lista completa de uma linha ----

// ---- Exportação ----

// BOM UTF-8 para o Excel reconhecer a acentuação, como em `reports.mock.ts`.
const BOM = String.fromCharCode(0xfeff);

function toHours(milliseconds: number | null): string {
	if (milliseconds === null) return '';
	return (milliseconds / HOUR_MS).toFixed(1).replace('.', ',');
}

function csvLine(
	type: string,
	name: string,
	mode: string,
	timeStats: SlaReportTimeStats,
	currentState: SlaReportCurrent
): string {
	return [
		type,
		name,
		mode,
		String(timeStats.completedCount),
		toHours(timeStats.averageMs),
		toHours(timeStats.p90Ms),
		String(currentState.count),
		toHours(currentState.averageAgeMs),
		toHours(currentState.oldest[0]?.ageMs ?? null)
	].join(';');
}

export function getSlaReportCsvMock(query: SlaReportQuery): Promise<FileDownload> {
	let report: SlaReportResponse;

	try {
		report = buildReport(query);
	} catch (error) {
		return Promise.reject(error);
	}

	const lines = [
		'Tipo;Etapa / Status;Modo;Concluídas;Tempo médio (h);Tempo p90 (h);Em andamento agora;Idade média atual (h);Mais antiga (h)',
		...report.stages.map((row) =>
			csvLine('Etapa', getSlaStageLabel(row), '', row.timeStats, row.current)
		),
		...report.nonStageStatuses.map((row) =>
			csvLine(
				'Status sem etapa',
				row.statusName,
				SLA_NON_STAGE_MODE_LABELS[row.slaMode],
				row.timeStats,
				row.current
			)
		)
	];

	return Promise.resolve({
		blob: new Blob([BOM, `${lines.join('\r\n')}\r\n`], { type: 'text/csv;charset=utf-8' }),
		filename: `relatorio-sla-${report.calculatedAt.slice(0, 10)}.csv`
	});
}
