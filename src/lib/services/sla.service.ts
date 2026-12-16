import {
	getSlaState as getSlaStateApi,
	pauseSla as pauseSlaApi,
	resumeSla as resumeSlaApi
} from '$lib/api/sla.api';
import {
	SLA_DEPENDENCY_MAX_LENGTH,
	SLA_DEPENDENCY_MIN_LENGTH,
	SLA_EXTERNAL_PROTOCOL_MAX_LENGTH,
	SLA_JUSTIFICATION_MAX_LENGTH,
	SLA_JUSTIFICATION_MIN_LENGTH,
	SLA_RESUME_NOTE_MAX_LENGTH,
	SLA_SUPPLIER_MAX_LENGTH,
	type PauseSlaPayload,
	type ResumeSlaPayload,
	type SlaCurrentPause,
	type SlaPauseActor,
	type SlaPauseDraft,
	type SlaPauseHistoryEntry,
	type SlaPauseReason,
	type SlaPauseStateResponse,
	type SlaPauseStatusSnapshot
} from '$lib/types/sla';
import { ApiError, type Result } from '$lib/types/result';

const INVALID_PAYLOAD_MESSAGE = 'Dados de SLA inválidos recebidos do servidor.';

export interface SlaServiceError {
	status?: number;
	code?: string;
	fields?: Record<string, string>;
	retryable?: boolean;
	message: string;
}

export function validateSlaPauseDraft(draft: SlaPauseDraft): Record<string, string> {
	const errors: Record<string, string> = {};
	const justification = draft.justification.trim();
	const dependency = draft.dependencyDescription.trim();
	const supplier = draft.supplierName.trim();
	const externalProtocol = draft.externalProtocol.trim();

	if (draft.reason !== 'requester' && draft.reason !== 'third_party') {
		errors['reason'] = 'Selecione o motivo da pausa.';
	}

	if (justification.length < SLA_JUSTIFICATION_MIN_LENGTH) {
		errors['justification'] =
			`Informe a justificativa (${SLA_JUSTIFICATION_MIN_LENGTH}..${SLA_JUSTIFICATION_MAX_LENGTH} caracteres).`;
	} else if (justification.length > SLA_JUSTIFICATION_MAX_LENGTH) {
		errors['justification'] = `Limite de ${SLA_JUSTIFICATION_MAX_LENGTH} caracteres excedido.`;
	}

	if (dependency.length < SLA_DEPENDENCY_MIN_LENGTH) {
		errors['dependencyDescription'] =
			`Descreva a dependência (${SLA_DEPENDENCY_MIN_LENGTH}..${SLA_DEPENDENCY_MAX_LENGTH} caracteres).`;
	} else if (dependency.length > SLA_DEPENDENCY_MAX_LENGTH) {
		errors['dependencyDescription'] = `Limite de ${SLA_DEPENDENCY_MAX_LENGTH} caracteres excedido.`;
	}

	if (draft.reason === 'third_party' && supplier.length === 0) {
		errors['supplierName'] = 'Informe o fornecedor ou terceiro envolvido.';
	} else if (supplier.length > SLA_SUPPLIER_MAX_LENGTH) {
		errors['supplierName'] = `Limite de ${SLA_SUPPLIER_MAX_LENGTH} caracteres excedido.`;
	}

	if (externalProtocol.length > SLA_EXTERNAL_PROTOCOL_MAX_LENGTH) {
		errors['externalProtocol'] =
			`Limite de ${SLA_EXTERNAL_PROTOCOL_MAX_LENGTH} caracteres excedido.`;
	}

	return errors;
}

export function buildSlaPausePayload(draft: SlaPauseDraft): PauseSlaPayload {
	const supplier = draft.supplierName.trim();
	const externalProtocol = draft.externalProtocol.trim();

	return {
		reason: draft.reason as SlaPauseReason,
		justification: draft.justification.trim(),
		dependencyDescription: draft.dependencyDescription.trim(),
		...(draft.reason === 'third_party' && supplier ? { supplierName: supplier } : {}),
		...(externalProtocol ? { externalProtocol } : {})
	};
}

export function validateSlaResumeNote(note: string): string | null {
	const normalized = note.trim();
	if (normalized.length > SLA_RESUME_NOTE_MAX_LENGTH) {
		return `Limite de ${SLA_RESUME_NOTE_MAX_LENGTH} caracteres excedido.`;
	}
	return null;
}

export function buildSlaResumePayload(note: string): ResumeSlaPayload {
	const resumeNote = note.trim();
	return resumeNote ? { resumeNote } : {};
}

export function resolveSlaError(error: ApiError, fallback: string): SlaServiceError {
	if (error.status === 409 && error.code === 'sla_already_paused') {
		return {
			status: error.status,
			code: error.code,
			message: 'O SLA desta solicitação já está pausado.',
			retryable: false
		};
	}

	if (error.status === 409 && error.code === 'sla_not_paused') {
		return {
			status: error.status,
			code: error.code,
			message: 'O SLA desta solicitação não está pausado.',
			retryable: false
		};
	}

	if (error.status === 409 && error.code === 'sla_request_closed') {
		return {
			status: error.status,
			code: error.code,
			message: 'A solicitação foi encerrada e o SLA não pode ser alterado.',
			retryable: false
		};
	}

	if (error.status === 409 && error.code === 'request_not_found') {
		return {
			status: error.status,
			code: error.code,
			message: 'Solicitação não encontrada.',
			retryable: false
		};
	}

	switch (error.status) {
		case 400:
			return {
				status: error.status,
				code: error.code,
				fields: error.fields,
				message: error.message || fallback,
				retryable: false
			};
		case 401:
			return {
				status: error.status,
				code: error.code,
				message: 'Sua sessão expirou. Entre novamente para continuar.',
				retryable: false
			};
		case 403:
			return {
				status: error.status,
				code: error.code,
				message: 'Você não tem permissão para acessar o SLA desta solicitação.',
				retryable: false
			};
		case 404:
			return {
				status: error.status,
				code: error.code,
				message: 'Solicitação não encontrada.',
				retryable: false
			};
		case 409:
			return {
				status: error.status,
				code: error.code,
				message: 'O estado do SLA foi alterado por outra pessoa. Recarregue e tente novamente.',
				retryable: false
			};
		default:
			return {
				status: error.status,
				code: error.code,
				message: error.status >= 500 ? fallback : error.message || fallback,
				retryable: error.status >= 500
			};
	}
}

export async function getSlaState(
	protocol: string,
	fetchImpl?: typeof fetch
): Promise<Result<SlaPauseStateResponse>> {
	try {
		const data = await getSlaStateApi(protocol, fetchImpl);

		if (!isSlaPauseStateResponse(data)) {
			return { ok: false, error: { message: INVALID_PAYLOAD_MESSAGE } };
		}

		return { ok: true, data };
	} catch (error) {
		return { ok: false, error: toError(error, 'Não foi possível carregar o estado do SLA.') };
	}
}

export async function pauseSla(
	protocol: string,
	payload: PauseSlaPayload,
	fetchImpl?: typeof fetch
): Promise<Result<SlaPauseStateResponse>> {
	try {
		const data = await pauseSlaApi(protocol, payload, fetchImpl);

		if (!isSlaPauseStateResponse(data)) {
			return { ok: false, error: { message: INVALID_PAYLOAD_MESSAGE } };
		}

		return { ok: true, data };
	} catch (error) {
		return { ok: false, error: toError(error, 'Não foi possível pausar o SLA.') };
	}
}

export async function resumeSla(
	protocol: string,
	payload: ResumeSlaPayload,
	fetchImpl?: typeof fetch
): Promise<Result<SlaPauseStateResponse>> {
	try {
		const data = await resumeSlaApi(protocol, payload, fetchImpl);

		if (!isSlaPauseStateResponse(data)) {
			return { ok: false, error: { message: INVALID_PAYLOAD_MESSAGE } };
		}

		return { ok: true, data };
	} catch (error) {
		return { ok: false, error: toError(error, 'Não foi possível retomar o SLA.') };
	}
}

function toError(error: unknown, fallback: string): SlaServiceError {
	if (error instanceof ApiError) {
		return resolveSlaError(error, fallback);
	}

	return {
		message: 'Não foi possível conectar ao servidor.',
		retryable: true
	};
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const ISO_UTC_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

function isIsoDate(value: unknown): value is string {
	if (typeof value !== 'string' || !ISO_UTC_PATTERN.test(value)) return false;

	const time = Date.parse(value);
	if (Number.isNaN(time)) return false;

	return new Date(time).toISOString().slice(0, 19) === value.slice(0, 19);
}

function isNonNegativeInteger(value: unknown): value is number {
	return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isNullableString(value: unknown): value is string | null {
	return value === null || typeof value === 'string';
}

function isPauseReason(value: unknown): value is SlaPauseReason {
	return value === 'requester' || value === 'third_party';
}

function isStatusSnapshot(value: unknown): value is SlaPauseStatusSnapshot {
	return (
		isRecord(value) &&
		(value.statusId === null || Number.isInteger(value.statusId)) &&
		typeof value.name === 'string'
	);
}

function isNullableStatusSnapshot(value: unknown): value is SlaPauseStatusSnapshot | null {
	return value === null || isStatusSnapshot(value);
}

function isActor(value: unknown): value is SlaPauseActor {
	return isRecord(value) && Number.isInteger(value.userId) && typeof value.displayName === 'string';
}

function isNullableActor(value: unknown): value is SlaPauseActor | null {
	return value === null || isActor(value);
}

function isPauseBase(value: Record<string, unknown>): boolean {
	return (
		typeof value.pauseId === 'string' &&
		isPauseReason(value.reason) &&
		typeof value.justification === 'string' &&
		typeof value.dependencyDescription === 'string' &&
		isNullableString(value.supplierName) &&
		isNullableString(value.externalProtocol) &&
		isNullableStatusSnapshot(value.statusAtPause) &&
		isIsoDate(value.startedAt) &&
		isNullableActor(value.createdBy)
	);
}

function isCurrentPause(value: unknown): value is SlaCurrentPause {
	return isRecord(value) && isPauseBase(value);
}

function isNullableCurrentPause(value: unknown): value is SlaCurrentPause | null {
	return value === null || isCurrentPause(value);
}

function isHistoryEntry(value: unknown): value is SlaPauseHistoryEntry {
	return (
		isRecord(value) &&
		isPauseBase(value) &&
		isIsoDate(value.endedAt) &&
		isNonNegativeInteger(value.durationMinutes) &&
		isNullableActor(value.endedBy) &&
		isNullableString(value.resumeNote)
	);
}

function isSlaPauseStateResponse(value: unknown): value is SlaPauseStateResponse {
	return (
		isRecord(value) &&
		typeof value.protocol === 'string' &&
		typeof value.isPaused === 'boolean' &&
		isNullableCurrentPause(value.currentPause) &&
		Array.isArray(value.history) &&
		value.history.every(isHistoryEntry) &&
		isNonNegativeInteger(value.totalPausedMinutes) &&
		isIsoDate(value.calculatedAt)
	);
}
