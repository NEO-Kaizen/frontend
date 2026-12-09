import { fetchSlaPolicy, createSlaPolicyVersion } from '$lib/api/sla-policy.api';
import {
	toSlaPolicyDraft,
	DEFAULT_SLA_DEVELOPMENT_PARAMS,
	DEFAULT_SLA_MATRIX,
	DEFAULT_SLA_STAGE_ENABLED
} from '$lib/config/sla-policy.defaults';
import { ApiError, type Result } from '$lib/types/result';
import {
	isValidSlaDevelopmentParams,
	isValidSlaJustification,
	isValidSlaMatrix,
	isValidSlaStageEnabled
} from '$lib/utils/validations';
import type {
	CreateSlaPolicyVersionRequest,
	SlaPolicyDraft,
	SlaPolicyLoadError,
	SlaPolicyVersion
} from '$lib/types/sla-policy';

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function toFriendlyLoadError(error: unknown): SlaPolicyLoadError {
	if (error instanceof ApiError) {
		if (error.status === 403) {
			return {
				status: 403,
				code: error.code,
				message: 'Você não tem permissão para visualizar a política de SLA.'
			};
		}
		if (error.status === 404 && error.code === 'sla_policy_no_active_version') {
			return {
				status: 404,
				code: error.code,
				message: 'Nenhuma versão vigente da política de SLA foi encontrada.'
			};
		}
		return {
			status: error.status,
			code: error.code,
			message: error.message || 'Não foi possível carregar a política de SLA.'
		};
	}
	return { message: 'Não foi possível carregar a política de SLA.' };
}

function toFriendlySaveError(error: unknown): {
	status?: number;
	code?: string;
	message: string;
	fields?: Record<string, string>;
} {
	if (error instanceof ApiError) {
		if (error.status === 409) {
			return {
				status: 409,
				code: error.code,
				message:
					error.message || 'A política de SLA foi alterada. Recarregue a página e tente novamente.'
			};
		}
		if (error.status === 400) {
			const raw = (error as ApiError & { fields?: unknown }).fields;
			const fields = isRecord(raw)
				? (Object.fromEntries(
						Object.entries(raw).filter(([, v]) => typeof v === 'string')
					) as Record<string, string>)
				: undefined;
			return {
				status: 400,
				code: error.code,
				message: error.message || 'Revise os campos da política de SLA.',
				fields
			};
		}
		return {
			status: error.status,
			code: error.code,
			message: error.message || 'Não foi possível salvar a política de SLA.'
		};
	}
	return { message: 'Não foi possível conectar ao servidor.' };
}

function sanitizeMatrixValues(
	value: unknown,
	fallback: Record<'low' | 'medium' | 'high' | 'critical', number>
) {
	const source = isRecord(value) ? value : {};
	const read = (k: 'low' | 'medium' | 'high' | 'critical') => {
		const n = source[k];
		if (typeof n === 'number' && Number.isFinite(n) && n >= 0) return n;
		return fallback[k];
	};
	return {
		critical: read('critical'),
		high: read('high'),
		medium: read('medium'),
		low: read('low')
	};
}

function sanitizeSlaPolicyVersion(raw: unknown): SlaPolicyVersion | null {
	if (!isRecord(raw)) return null;
	const source = raw;
	const matrixRaw = isRecord(source.matrix) ? source.matrix : {};
	const assignmentRaw = isRecord(matrixRaw.assignment) ? matrixRaw.assignment : {};
	const devRaw = isRecord(source.development) ? source.development : {};
	const enabledRaw = isRecord(source.slaEnabled) ? source.slaEnabled : {};

	const matrix = {
		assignment: {
			triage: sanitizeMatrixValues(assignmentRaw.triage, DEFAULT_SLA_MATRIX.assignment.triage),
			mapping: sanitizeMatrixValues(assignmentRaw.mapping, DEFAULT_SLA_MATRIX.assignment.mapping)
		},
		triage: sanitizeMatrixValues(matrixRaw.triage, DEFAULT_SLA_MATRIX.triage),
		mapping: sanitizeMatrixValues(matrixRaw.mapping, DEFAULT_SLA_MATRIX.mapping),
		homologation: sanitizeMatrixValues(matrixRaw.homologation, DEFAULT_SLA_MATRIX.homologation)
	};

	const development = {
		defaultHours:
			typeof devRaw.defaultHours === 'number'
				? devRaw.defaultHours
				: DEFAULT_SLA_DEVELOPMENT_PARAMS.defaultHours,
		minHours:
			typeof devRaw.minHours === 'number'
				? devRaw.minHours
				: DEFAULT_SLA_DEVELOPMENT_PARAMS.minHours,
		maxHours:
			typeof devRaw.maxHours === 'number'
				? devRaw.maxHours
				: DEFAULT_SLA_DEVELOPMENT_PARAMS.maxHours
	};

	const slaEnabled = {
		assignment:
			typeof enabledRaw.assignment === 'boolean'
				? enabledRaw.assignment
				: DEFAULT_SLA_STAGE_ENABLED.assignment,
		triage:
			typeof enabledRaw.triage === 'boolean' ? enabledRaw.triage : DEFAULT_SLA_STAGE_ENABLED.triage,
		mapping:
			typeof enabledRaw.mapping === 'boolean'
				? enabledRaw.mapping
				: DEFAULT_SLA_STAGE_ENABLED.mapping,
		homologation:
			typeof enabledRaw.homologation === 'boolean'
				? enabledRaw.homologation
				: DEFAULT_SLA_STAGE_ENABLED.homologation,
		development:
			typeof enabledRaw.development === 'boolean'
				? enabledRaw.development
				: DEFAULT_SLA_STAGE_ENABLED.development
	};

	const calendarRaw = isRecord(source.calendar) ? source.calendar : {};
	const intervalsRaw = Array.isArray(calendarRaw.businessIntervals)
		? calendarRaw.businessIntervals
		: [];
	const holidaysRaw = Array.isArray(calendarRaw.holidays) ? calendarRaw.holidays : [];
	const triggersRaw = Array.isArray(source.consumptionTriggers) ? source.consumptionTriggers : [];

	return {
		id: typeof source.id === 'string' ? source.id : 'unknown',
		status: source.status === 'draft' || source.status === 'superseded' ? source.status : 'active',
		effectiveAt: typeof source.effectiveAt === 'string' ? source.effectiveAt : null,
		cutoffAt: typeof source.cutoffAt === 'string' ? source.cutoffAt : null,
		createdAt: typeof source.createdAt === 'string' ? source.createdAt : null,
		createdBy: typeof source.createdBy === 'string' ? source.createdBy : null,
		justification: typeof source.justification === 'string' ? source.justification : null,
		slaEnabled,
		matrix,
		development,
		calendar: {
			timezone:
				typeof calendarRaw.timezone === 'string' ? calendarRaw.timezone : 'America/Sao_Paulo',
			businessIntervals: intervalsRaw
				.filter(isRecord)
				.map((i) => ({ start: String(i.start ?? ''), end: String(i.end ?? '') }))
				.filter((i) => i.start && i.end),
			holidays: holidaysRaw
				.filter(isRecord)
				.map((h) => ({
					date: String(h.date ?? ''),
					scope: (h.scope === 'state' || h.scope === 'municipal' ? h.scope : 'national') as
						'national' | 'state' | 'municipal',
					description: String(h.description ?? '')
				}))
				.filter((h) => h.date)
		},
		consumptionTriggers: triggersRaw
			.filter(isRecord)
			.map((t) => ({
				stage: (
					['assignment', 'triage', 'mapping', 'homologation', 'development'] as const
				).includes(t.stage as any)
					? (t.stage as any)
					: 'triage',
				thresholdPercent: typeof t.thresholdPercent === 'number' ? t.thresholdPercent : 0
			}))
			.filter((t) => t.thresholdPercent > 0)
	};
}

export async function loadSlaPolicyStrict(
	fetchImpl?: typeof fetch
): Promise<Result<SlaPolicyVersion>> {
	try {
		const data = sanitizeSlaPolicyVersion(await fetchSlaPolicy(fetchImpl));
		if (!data) return { ok: false, error: { message: 'Resposta inválida da política de SLA.' } };
		return { ok: true, data };
	} catch (error) {
		console.warn('[sla-policy] Falha ao carregar política de SLA.', error);
		return { ok: false, error: toFriendlyLoadError(error) };
	}
}

export function validateSlaPolicyDraft(draft: SlaPolicyDraft): {
	valid: boolean;
	message?: string;
} {
	if (!isValidSlaJustification(draft.justification)) {
		return { valid: false, message: 'Informe uma justificativa para a nova versão.' };
	}
	if (!isValidSlaStageEnabled(draft.slaEnabled)) {
		return { valid: false, message: 'Configuração de etapas inválida.' };
	}
	if (!isValidSlaDevelopmentParams(draft.development)) {
		return {
			valid: false,
			message: 'Parâmetros de desenvolvimento inválidos. Use min <= padrão <= max (4h a 160h).'
		};
	}
	const matrixValidation = isValidSlaMatrix(draft.matrix, draft.slaEnabled);
	if (!matrixValidation.valid) {
		return { valid: false, message: matrixValidation.message ?? 'Matriz de SLA inválida.' };
	}
	return { valid: true };
}

function normalizeDraftForSave(payload: SlaPolicyDraft): CreateSlaPolicyVersionRequest {
	const draft = structuredClone(payload);
	const zero = { low: 0, medium: 0, high: 0, critical: 0 } as const;
	if (!draft.slaEnabled.assignment) {
		draft.matrix.assignment.triage = { ...zero };
		draft.matrix.assignment.mapping = { ...zero };
	}
	for (const stage of ['triage', 'mapping', 'homologation'] as const) {
		if (!draft.slaEnabled[stage]) draft.matrix[stage] = { ...zero };
	}
	return { ...draft, justification: draft.justification.trim() };
}

export async function saveSlaPolicyVersion(
	payload: SlaPolicyDraft
): Promise<Result<SlaPolicyDraft>> {
	const validation = validateSlaPolicyDraft(payload);
	if (!validation.valid) {
		return { ok: false, error: { message: validation.message ?? 'Dados inválidos.' } };
	}

	try {
		const normalized = normalizeDraftForSave(payload);
		const data = sanitizeSlaPolicyVersion(await createSlaPolicyVersion(normalized));
		if (!data) return { ok: false, error: { message: 'Resposta inválida da política de SLA.' } };
		return {
			ok: true,
			data: {
				justification: '',
				slaEnabled: structuredClone(data.slaEnabled),
				matrix: structuredClone(data.matrix),
				development: structuredClone(data.development)
			}
		};
	} catch (error) {
		const mapped = toFriendlySaveError(error);
		return { ok: false, error: mapped };
	}
}

export function createDefaultSlaPolicyDraft(current?: SlaPolicyVersion | null): SlaPolicyDraft {
	if (current) return toSlaPolicyDraft(current);
	return toSlaPolicyDraft({
		...structuredClone({
			id: 'default',
			status: 'active' as const,
			slaEnabled: DEFAULT_SLA_STAGE_ENABLED,
			matrix: DEFAULT_SLA_MATRIX,
			development: DEFAULT_SLA_DEVELOPMENT_PARAMS,
			calendar: { timezone: 'America/Sao_Paulo', businessIntervals: [], holidays: [] },
			consumptionTriggers: []
		}),
		justification: null
	} as SlaPolicyVersion);
}
