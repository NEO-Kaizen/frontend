import {
	fetchSlaPolicy,
	fetchSlaTimezones,
	createSlaPolicyVersion,
	listSlaPolicyVersions,
	getSlaPolicyVersion,
	activateSlaPolicyVersion as requestActivateSlaPolicyVersion
} from '$lib/api/sla-policy.api';
import { toSlaPolicyDraft, DEFAULT_SLA_POLICY_VIEW } from '$lib/config/sla-policy.defaults';
import { ApiError, type Result } from '$lib/types/result';
import {
	isValidSlaCalendar,
	isValidSlaConsumptionTriggers,
	isValidSlaDevelopmentParams,
	isValidSlaJustification,
	isValidSlaMatrix,
	isValidSlaStageEnabled
} from '$lib/utils/validations';
import {
	SLA_PRIORITY_BY_ID,
	SLA_PRIORITY_ID_BY_PRIORITY,
	SLA_PRIORITY_IDS,
	type CreateSlaPolicyVersionRequest,
	type ListSlaPolicyVersionsQuery,
	type SlaAssignmentContext,
	type SlaCalendar,
	type SlaConsumptionTrigger,
	type SlaHoliday,
	type SlaHolidayScope,
	type SlaMatrixValues,
	type SlaPolicyActiveResponse,
	type SlaPolicyDraft,
	type SlaPolicyHistoryPage,
	type SlaPolicyHistoryQuery,
	type SlaPolicyLoadError,
	type SlaPolicyState,
	type SlaPolicyVersionListResponse,
	type SlaPolicyVersionResponse,
	type SlaPolicyView,
	type SlaPriorityId,
	type SlaStageKey,
	type SlaStagePolicy,
	type SlaTarget,
	type SlaTargetStageKey
} from '$lib/types/sla-policy';

const DEFAULT_PAGE_SIZE = 20;
const ZERO_MATRIX: SlaMatrixValues = { low: 0, medium: 0, high: 0, critical: 0 };

const ASSIGNMENT_CONTEXT_BY_MATRIX_KEY: Record<'triage' | 'mapping', SlaAssignmentContext> = {
	triage: 'assignment_triage',
	mapping: 'assignment_mapping'
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function isPositiveInt(value: unknown): value is number {
	return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function isNullableString(value: unknown): value is string | null {
	return value === null || typeof value === 'string';
}

function isState(value: unknown): value is SlaPolicyState {
	return value === 'draft' || value === 'active' || value === 'superseded';
}

function isStageKey(value: unknown): value is SlaStageKey {
	return (
		value === 'assignment' ||
		value === 'triage' ||
		value === 'mapping' ||
		value === 'development' ||
		value === 'homologation'
	);
}

function isTargetStageKey(value: unknown): value is SlaTargetStageKey {
	return isStageKey(value) && value !== 'development';
}

function isAssignmentContext(value: unknown): value is SlaAssignmentContext {
	return value === 'assignment_triage' || value === 'assignment_mapping';
}

function isPriorityId(value: unknown): value is SlaPriorityId {
	return typeof value === 'number' && (SLA_PRIORITY_IDS as readonly number[]).includes(value);
}

function isHolidayScope(value: unknown): value is SlaHolidayScope {
	return value === 'national' || value === 'state' || value === 'municipal';
}

const MAX_PAGE_SIZE = 100;

export function isSlaVersionId(value: unknown): value is string {
	return typeof value === 'string' && /^[1-9]\d*$/.test(value);
}

export function parseSlaPolicyHistoryQuery(params: URLSearchParams): SlaPolicyHistoryQuery {
	const rawState = params.get('state');
	const rawPage = params.get('page');
	const rawPageSize = params.get('pageSize');
	const page = rawPage && isPositiveInt(Number(rawPage)) ? Number(rawPage) : undefined;
	const parsedPageSize = rawPageSize ? Number(rawPageSize) : undefined;

	return {
		state: rawState && isState(rawState) ? rawState : undefined,
		page,
		pageSize:
			parsedPageSize && isPositiveInt(parsedPageSize) && parsedPageSize <= MAX_PAGE_SIZE
				? parsedPageSize
				: undefined
	};
}

interface FriendlySlaErrorRule {
	status: number;
	code?: string;
	message: string;
}

interface FriendlySlaErrorOptions {
	fallbackMessage: string;
	permissionMessage?: string;
	rules?: readonly FriendlySlaErrorRule[];
	includeApiErrorStatus?: boolean;
}

// Cascata única status/code -> mensagem amigável das operações de SLA; cada
// função abaixo só declara as regras próprias (403, códigos de negócio, 400).
function toFriendlySlaError(error: unknown, options: FriendlySlaErrorOptions): SlaPolicyLoadError {
	if (error instanceof ApiError) {
		const rule = options.rules?.find(
			(candidate) =>
				candidate.status === error.status &&
				(candidate.code === undefined || candidate.code === error.code)
		);
		if (rule) return { status: error.status, code: error.code, message: rule.message };
		if (error.status === 403 && options.permissionMessage) {
			return { status: 403, code: error.code, message: options.permissionMessage };
		}
		if (options.includeApiErrorStatus) {
			return { status: error.status, code: error.code, message: options.fallbackMessage };
		}
	}
	return { message: options.fallbackMessage };
}

function toFriendlyLoadError(error: unknown): SlaPolicyLoadError {
	return toFriendlySlaError(error, {
		fallbackMessage: 'Não foi possível carregar a política de SLA.',
		permissionMessage: 'Você não tem permissão para visualizar a política de SLA.',
		rules: [
			{
				status: 404,
				code: 'sla_policy_no_active_version',
				message: 'Nenhuma versão vigente da política de SLA foi encontrada.'
			}
		],
		includeApiErrorStatus: true
	});
}

function toFriendlyHistoryError(error: unknown): SlaPolicyLoadError {
	return toFriendlySlaError(error, {
		fallbackMessage: 'Não foi possível carregar o histórico da política de SLA.',
		permissionMessage: 'Você não tem permissão para visualizar o histórico da política de SLA.',
		includeApiErrorStatus: true
	});
}

function toFriendlyActionError(
	error: unknown,
	fallbackMessage: string,
	permissionAction: string,
	conflictFallbackMessage = 'Não foi possível ativar a versão. Recarregue a página e tente novamente.',
	extraRules: readonly FriendlySlaErrorRule[] = []
): SlaPolicyLoadError {
	return toFriendlySlaError(error, {
		fallbackMessage,
		permissionMessage: `Você não tem permissão para ${permissionAction}.`,
		rules: [
			...extraRules,
			{ status: 404, message: 'A versão selecionada não foi encontrada.' },
			{
				status: 409,
				code: 'sla_policy_version_already_active',
				message: 'Essa versão já está vigente.'
			},
			{
				// Backend#344+ permite reativar substituídas; a regra fica para
				// rollback seguro contra backend anterior, que ainda rejeita.
				status: 409,
				code: 'sla_policy_version_immutable',
				message: 'Essa versão foi substituída e não pode ser ativada.'
			},
			{
				status: 409,
				message: conflictFallbackMessage
			}
		]
	});
}

function toFriendlySaveError(error: unknown): SlaPolicyLoadError {
	if (error instanceof ApiError && error.status === 400) {
		const raw = (error as ApiError & { fields?: unknown }).fields;
		const fields = isRecord(raw)
			? (Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'string')) as Record<
					string,
					string
				>)
			: undefined;
		return {
			status: 400,
			code: error.code,
			message: 'Revise os campos destacados e tente novamente.',
			fields
		};
	}
	return toFriendlySlaError(error, {
		fallbackMessage: 'Não foi possível conectar ao servidor.',
		permissionMessage: 'Você não tem permissão para salvar a política de SLA.',
		rules: [
			{
				status: 409,
				code: 'sla_enabled_target_conflict',
				message: 'Há metas ativas em etapas desabilitadas. Revise a matriz antes de salvar.'
			},
			{
				status: 409,
				code: 'sla_policy_version_conflict',
				message: 'Outra versão foi criada ao mesmo tempo. Recarregue a página e tente novamente.'
			},
			{
				status: 409,
				message: 'Não foi possível salvar a versão por conflito com a política vigente.'
			}
		]
	});
}

function parseDevelopment(raw: unknown): SlaPolicyDraft['development'] | null {
	if (!isRecord(raw)) return null;
	const { defaultHours, minHours, maxHours } = raw;
	if (!isPositiveInt(defaultHours) || !isPositiveInt(minHours) || !isPositiveInt(maxHours)) {
		return null;
	}
	return { defaultHours, minHours, maxHours };
}

function parseCalendar(raw: unknown): SlaCalendar | null {
	// Parse apenas estrutural (tipos por item, abaixo): a validação semântica
	// (formatos de feriado/fuso) roda sobre o draft já resolvido — inclusive o
	// fallback legado de nome — em validateSlaPolicyDraft, não sobre o payload
	// cru do servidor, que pode trazer o formato anterior ao backend#344.
	if (!isRecord(raw) || typeof raw.timezone !== 'string') return null;
	if (!Array.isArray(raw.intervals) || !Array.isArray(raw.holidays)) return null;

	const intervals: SlaCalendar['intervals'] = [];
	for (const item of raw.intervals) {
		if (!isRecord(item)) return null;
		const { weekday, startTime, endTime } = item;
		if (
			typeof weekday !== 'number' ||
			typeof startTime !== 'string' ||
			typeof endTime !== 'string'
		) {
			return null;
		}
		intervals.push({ weekday, startTime, endTime });
	}

	const holidays: SlaHoliday[] = [];
	for (const item of raw.holidays) {
		if (!isRecord(item)) return null;
		const { date, scope, scopeValue, name, description } = item;
		// Contrato do backend#344: `name` obrigatório e `description` opcional
		// (string ou null). Resposta de backend anterior, sem `name`, usa a
		// description como nome — o mesmo preenchimento da migration de dados.
		const resolvedName =
			typeof name === 'string' && name.trim().length > 0
				? name
				: typeof description === 'string' && description.trim().length > 0
					? description
					: null;
		if (
			typeof date !== 'string' ||
			!isHolidayScope(scope) ||
			!isNullableString(scopeValue) ||
			!resolvedName ||
			(description !== undefined && !isNullableString(description))
		) {
			return null;
		}
		holidays.push({
			date,
			name: resolvedName,
			scope,
			scopeValue,
			description: typeof description === 'string' ? description : null
		});
	}

	return { timezone: raw.timezone, intervals, holidays };
}

function parseTriggers(raw: unknown): SlaConsumptionTrigger[] | null {
	if (!isValidSlaConsumptionTriggers(raw)) return null;
	return (raw as SlaConsumptionTrigger[]).map((trigger) => ({
		stageKey: trigger.stageKey,
		thresholdPercent: trigger.thresholdPercent
	}));
}

function parseStages(raw: unknown): SlaStagePolicy[] | null {
	if (!Array.isArray(raw) || raw.length !== 5) return null;
	const stages: SlaStagePolicy[] = [];
	const seen = new Set<SlaStageKey>();
	for (const item of raw) {
		if (!isRecord(item) || !isStageKey(item.stageKey) || typeof item.slaEnabled !== 'boolean') {
			return null;
		}
		if (seen.has(item.stageKey)) return null;
		seen.add(item.stageKey);
		stages.push({ stageKey: item.stageKey, slaEnabled: item.slaEnabled });
	}
	for (const stage of ['assignment', 'triage', 'mapping', 'development', 'homologation'] as const) {
		if (!seen.has(stage)) return null;
	}
	return stages;
}

function parseTargets(raw: unknown, stages: SlaStagePolicy[]): SlaTarget[] | null {
	if (!Array.isArray(raw)) return null;
	const targets: SlaTarget[] = [];
	const seen = new Set<string>();

	for (const item of raw) {
		if (!isRecord(item)) return null;
		const { stageKey, priorityId, targetMinutes } = item;
		if (!isTargetStageKey(stageKey) || !isPriorityId(priorityId) || !isPositiveInt(targetMinutes)) {
			return null;
		}
		const context = item.context;
		const validContext = isAssignmentContext(context) ? context : null;
		if (stageKey === 'assignment' ? !isAssignmentContext(context) : context !== null) {
			return null;
		}
		const key = `${stageKey}-${validContext ?? 'null'}-${priorityId}`;
		if (seen.has(key)) return null;
		seen.add(key);
		targets.push({ stageKey, context: validContext, priorityId, targetMinutes });
	}

	for (const stage of stages) {
		if (!stage.slaEnabled || !isTargetStageKey(stage.stageKey)) continue;
		const contexts: readonly (SlaAssignmentContext | null)[] =
			stage.stageKey === 'assignment' ? ['assignment_triage', 'assignment_mapping'] : [null];
		for (const context of contexts) {
			for (const priorityId of SLA_PRIORITY_IDS) {
				if (!seen.has(`${stage.stageKey}-${context ?? 'null'}-${priorityId}`)) return null;
			}
		}
	}

	return targets;
}

function parseVersion(raw: unknown): SlaPolicyVersionResponse | null {
	if (!isRecord(raw)) return null;
	const {
		versionId,
		versionNumber,
		state,
		justification,
		createdBy,
		createdAt,
		activatedBy,
		activatedAt,
		effectiveFrom,
		cutoverAt
	} = raw;

	if (
		!isPositiveInt(versionId) ||
		!isPositiveInt(versionNumber) ||
		!isState(state) ||
		typeof justification !== 'string' ||
		typeof createdBy !== 'string' ||
		typeof createdAt !== 'string' ||
		!isNullableString(activatedBy) ||
		!isNullableString(activatedAt) ||
		!isNullableString(effectiveFrom) ||
		!isNullableString(cutoverAt)
	) {
		return null;
	}

	const stages = parseStages(raw.stages);
	const development = parseDevelopment(raw.development);
	const calendar = parseCalendar(raw.calendar);
	const consumptionTriggers = parseTriggers(raw.consumptionTriggers);
	if (!stages || !development || !calendar || !consumptionTriggers) return null;

	const targets = parseTargets(raw.targets, stages);
	if (!targets) return null;

	return {
		versionId,
		versionNumber,
		state,
		justification,
		createdBy,
		createdAt,
		activatedBy,
		activatedAt,
		effectiveFrom,
		cutoverAt,
		stages,
		targets,
		development,
		calendar,
		consumptionTriggers
	};
}

function parseListResponse(raw: unknown): SlaPolicyVersionListResponse | null {
	if (!isRecord(raw)) return null;
	const { data, page, pageSize, total, totalPages } = raw;
	if (
		!Array.isArray(data) ||
		!isPositiveInt(page) ||
		!isPositiveInt(pageSize) ||
		typeof total !== 'number' ||
		total < 0 ||
		typeof totalPages !== 'number' ||
		totalPages < 0
	) {
		return null;
	}

	const items: SlaPolicyVersionListResponse['data'] = [];
	for (const item of data) {
		if (!isRecord(item)) return null;
		const {
			versionId,
			versionNumber,
			state,
			justification,
			createdBy,
			createdAt,
			activatedBy,
			activatedAt,
			effectiveFrom,
			cutoverAt
		} = item;
		if (
			!isPositiveInt(versionId) ||
			!isPositiveInt(versionNumber) ||
			!isState(state) ||
			typeof justification !== 'string' ||
			typeof createdBy !== 'string' ||
			typeof createdAt !== 'string' ||
			!isNullableString(activatedBy) ||
			!isNullableString(activatedAt) ||
			!isNullableString(effectiveFrom) ||
			!isNullableString(cutoverAt)
		) {
			return null;
		}
		items.push({
			versionId,
			versionNumber,
			state,
			justification,
			createdBy,
			createdAt,
			activatedBy,
			activatedAt,
			effectiveFrom,
			cutoverAt
		});
	}

	return { data: items, page, pageSize, total, totalPages };
}

function toView(response: SlaPolicyVersionResponse): SlaPolicyView {
	const matrix: SlaPolicyView['matrix'] = {
		assignment: {
			triage: { ...ZERO_MATRIX },
			mapping: { ...ZERO_MATRIX }
		},
		triage: { ...ZERO_MATRIX },
		mapping: { ...ZERO_MATRIX },
		homologation: { ...ZERO_MATRIX }
	};
	const slaEnabled = Object.fromEntries(
		response.stages.map((stage) => [stage.stageKey, stage.slaEnabled])
	) as SlaPolicyView['slaEnabled'];

	for (const target of response.targets) {
		const priority = SLA_PRIORITY_BY_ID[target.priorityId];
		const hours = target.targetMinutes / 60;
		if (target.stageKey === 'assignment') {
			const context =
				target.context === 'assignment_triage'
					? 'triage'
					: target.context === 'assignment_mapping'
						? 'mapping'
						: null;
			if (context) matrix.assignment[context][priority] = hours;
		} else {
			matrix[target.stageKey][priority] = hours;
		}
	}

	return {
		id: String(response.versionId),
		versionNumber: response.versionNumber,
		status: response.state,
		effectiveAt: response.effectiveFrom,
		cutoffAt: response.cutoverAt,
		createdAt: response.createdAt,
		createdBy: response.createdBy,
		justification: response.justification,
		slaEnabled,
		matrix,
		development: response.development,
		calendar: response.calendar,
		consumptionTriggers: response.consumptionTriggers
	};
}

function normalizeDraftForSave(payload: SlaPolicyDraft): SlaPolicyDraft {
	const draft = structuredClone(payload);
	if (!draft.slaEnabled.assignment) {
		draft.matrix.assignment.triage = { ...ZERO_MATRIX };
		draft.matrix.assignment.mapping = { ...ZERO_MATRIX };
	}
	for (const stage of ['triage', 'mapping', 'homologation'] as const) {
		if (!draft.slaEnabled[stage]) draft.matrix[stage] = { ...ZERO_MATRIX };
	}
	draft.consumptionTriggers = draft.consumptionTriggers.filter(
		(trigger) => draft.slaEnabled[trigger.stageKey]
	);
	draft.justification = draft.justification.trim();
	// Espelha a normalização do backend#344: nome e descrição sem espaços
	// nas bordas (descrição em branco vira null), UF em maiúsculas e
	// abrangência nacional sempre null.
	draft.calendar = {
		...draft.calendar,
		timezone: draft.calendar.timezone.trim(),
		holidays: draft.calendar.holidays.map((holiday) => ({
			...holiday,
			name: holiday.name.trim(),
			description: holiday.description?.trim() ? holiday.description.trim() : null,
			scopeValue:
				holiday.scope === 'national'
					? null
					: holiday.scope === 'state'
						? (holiday.scopeValue?.trim().toUpperCase() ?? null)
						: (holiday.scopeValue?.trim() ?? null)
		}))
	};
	return draft;
}

function toCreateRequest(draft: SlaPolicyDraft): CreateSlaPolicyVersionRequest {
	const normalized = normalizeDraftForSave(draft);
	const stages: SlaStagePolicy[] = (
		['assignment', 'triage', 'mapping', 'development', 'homologation'] as const
	).map((stageKey) => ({ stageKey, slaEnabled: normalized.slaEnabled[stageKey] }));

	const targets: SlaTarget[] = [];
	for (const contextKey of ['triage', 'mapping'] as const) {
		if (!normalized.slaEnabled.assignment) break;
		for (const priority of Object.keys(
			normalized.matrix.assignment[contextKey]
		) as (keyof SlaMatrixValues)[]) {
			const hours = normalized.matrix.assignment[contextKey][priority];
			if (hours <= 0) continue;
			targets.push({
				stageKey: 'assignment',
				context: ASSIGNMENT_CONTEXT_BY_MATRIX_KEY[contextKey],
				priorityId: SLA_PRIORITY_ID_BY_PRIORITY[priority],
				targetMinutes: Math.round(hours * 60)
			});
		}
	}
	for (const stageKey of ['triage', 'mapping', 'homologation'] as const) {
		if (!normalized.slaEnabled[stageKey]) continue;
		for (const priority of Object.keys(normalized.matrix[stageKey]) as (keyof SlaMatrixValues)[]) {
			const hours = normalized.matrix[stageKey][priority];
			if (hours <= 0) continue;
			targets.push({
				stageKey,
				context: null,
				priorityId: SLA_PRIORITY_ID_BY_PRIORITY[priority],
				targetMinutes: Math.round(hours * 60)
			});
		}
	}

	return {
		justification: normalized.justification,
		stages,
		targets,
		development: normalized.development,
		calendar: normalized.calendar,
		consumptionTriggers: normalized.consumptionTriggers.map((trigger) => ({
			stageKey: trigger.stageKey,
			thresholdPercent: trigger.thresholdPercent
		}))
	};
}

function invalidResponse(message: string): Result<never> {
	console.warn(`[sla-policy] ${message}`);
	return { ok: false, error: { message } };
}

export async function loadSlaPolicyStrict(
	fetchImpl?: typeof fetch
): Promise<Result<SlaPolicyView>> {
	try {
		const raw = await fetchSlaPolicy(fetchImpl);
		const parsed = parseVersion(raw as SlaPolicyActiveResponse);
		if (!parsed) return invalidResponse('Resposta inválida da política de SLA.');
		if (parsed.state !== 'active') return invalidResponse('A política retornada não está vigente.');
		return { ok: true, data: toView(parsed) };
	} catch (error) {
		console.warn('[sla-policy] Falha ao carregar política de SLA.', error);
		return { ok: false, error: toFriendlyLoadError(error) };
	}
}

export async function loadSlaTimezones(fetchImpl?: typeof fetch): Promise<Result<string[]>> {
	try {
		const raw = await fetchSlaTimezones(fetchImpl);
		if (!isRecord(raw) || !Array.isArray(raw.data) || raw.data.length === 0) {
			return invalidResponse('Resposta inválida da lista de fusos horários.');
		}
		if (raw.data.some((item) => typeof item !== 'string' || item.trim().length === 0)) {
			return invalidResponse('Resposta inválida da lista de fusos horários.');
		}
		return { ok: true, data: [...new Set(raw.data as string[])] };
	} catch (error) {
		console.warn('[sla-policy] Falha ao carregar fusos horários.', error);
		return {
			ok: false,
			error: toFriendlySlaError(error, {
				fallbackMessage: 'Não foi possível carregar a lista de fusos horários.',
				permissionMessage: 'Você não tem permissão para visualizar os fusos horários.'
			})
		};
	}
}

export async function loadSlaPolicyHistory(
	query: SlaPolicyHistoryQuery = {},
	fetchImpl?: typeof fetch
): Promise<Result<SlaPolicyHistoryPage>> {
	try {
		const apiQuery: ListSlaPolicyVersionsQuery = {
			page: query.page ?? 1,
			pageSize: query.pageSize ?? DEFAULT_PAGE_SIZE,
			state: query.state
		};
		const raw = await listSlaPolicyVersions(apiQuery, fetchImpl);
		const parsed = parseListResponse(raw);
		if (!parsed) return invalidResponse('Resposta inválida do histórico da política de SLA.');
		return {
			ok: true,
			data: {
				items: parsed.data,
				page: parsed.page,
				pageSize: parsed.pageSize,
				total: parsed.total,
				totalPages: parsed.totalPages
			}
		};
	} catch (error) {
		console.warn('[sla-policy] Falha ao carregar histórico da política de SLA.', error);
		return { ok: false, error: toFriendlyHistoryError(error) };
	}
}

export async function loadSlaPolicyVersionDetail(
	id: string,
	fetchImpl?: typeof fetch
): Promise<Result<SlaPolicyView>> {
	try {
		const parsed = parseVersion(await getSlaPolicyVersion(id, fetchImpl));
		if (!parsed) return invalidResponse('Resposta inválida da versão de SLA.');
		return { ok: true, data: toView(parsed) };
	} catch (error) {
		return {
			ok: false,
			error: toFriendlyActionError(
				error,
				'Não foi possível carregar a versão.',
				'visualizar a versão da política de SLA',
				'Não foi possível carregar a versão. Recarregue a página e tente novamente.'
			)
		};
	}
}

export async function activateSlaPolicyVersion(
	id: string,
	justification?: string,
	fetchImpl?: typeof fetch
): Promise<Result<SlaPolicyView>> {
	// Justificativa da ativação (em especial da reativação) é opcional no
	// backend: vazia significa omitir o body e usar a da criação da versão.
	const trimmed = justification?.trim() ?? '';
	if (trimmed.length > 1000) {
		return {
			ok: false,
			error: { message: 'A justificativa deve ter no máximo 1000 caracteres.' }
		};
	}
	try {
		const parsed = parseVersion(
			await requestActivateSlaPolicyVersion(id, trimmed.length > 0 ? trimmed : undefined, fetchImpl)
		);
		if (!parsed) return invalidResponse('Resposta inválida da versão de SLA.');
		return { ok: true, data: toView(parsed) };
	} catch (error) {
		return {
			ok: false,
			error: toFriendlyActionError(
				error,
				'Não foi possível ativar a versão da política de SLA.',
				'ativar a política de SLA',
				'Não foi possível ativar a versão. Recarregue a página e tente novamente.',
				[
					{
						status: 400,
						code: 'validation_error',
						message: 'Revise a justificativa e tente novamente.'
					}
				]
			)
		};
	}
}

export function validateSlaPolicyDraft(draft: SlaPolicyDraft): {
	valid: boolean;
	message?: string;
} {
	// Valida o draft cru: normalizar aqui zeraria metas de etapas desabilitadas
	// e esconderia a regra "slaEnabled=false sem meta ativa". A normalização
	// acontece apenas na montagem do payload (toCreateRequest).
	if (!isValidSlaJustification(draft.justification)) {
		return { valid: false, message: 'Informe uma justificativa para a nova versão.' };
	}
	if (!isValidSlaStageEnabled(draft.slaEnabled)) {
		return { valid: false, message: 'Configuração de etapas inválida.' };
	}
	if (!isValidSlaDevelopmentParams(draft.development)) {
		return {
			valid: false,
			message:
				'Parâmetros de desenvolvimento inválidos. Use inteiros entre 4h e 160h, com mínimo <= padrão <= máximo.'
		};
	}
	const matrixValidation = isValidSlaMatrix(draft.matrix, draft.slaEnabled);
	if (!matrixValidation.valid) {
		return { valid: false, message: matrixValidation.message ?? 'Matriz de SLA inválida.' };
	}
	const calendarValidation = isValidSlaCalendar(draft.calendar);
	if (!calendarValidation.valid) {
		return { valid: false, message: calendarValidation.message ?? 'Calendário inválido.' };
	}
	const triggerValidation = isValidSlaConsumptionTriggers(draft.consumptionTriggers);
	if (!triggerValidation.valid) {
		return { valid: false, message: triggerValidation.message ?? 'Gatilhos de consumo inválidos.' };
	}
	return { valid: true };
}

export async function saveSlaPolicyVersion(
	payload: SlaPolicyDraft,
	fetchImpl?: typeof fetch
): Promise<Result<SlaPolicyDraft>> {
	const validation = validateSlaPolicyDraft(payload);
	if (!validation.valid) {
		return { ok: false, error: { message: validation.message ?? 'Dados inválidos.' } };
	}

	try {
		const parsed = parseVersion(await createSlaPolicyVersion(toCreateRequest(payload), fetchImpl));
		if (!parsed) return invalidResponse('Resposta inválida da versão criada.');
		if (parsed.state !== 'draft') return invalidResponse('A versão criada não está em rascunho.');
		return { ok: true, data: toSlaPolicyDraft(toView(parsed)) };
	} catch (error) {
		console.warn('[sla-policy] Falha ao salvar versão da política de SLA.', error);
		return { ok: false, error: toFriendlySaveError(error) };
	}
}

export function createDefaultSlaPolicyDraft(current?: SlaPolicyView | null): SlaPolicyDraft {
	return toSlaPolicyDraft(current ?? DEFAULT_SLA_POLICY_VIEW);
}
