import {
	deleteRequestDraft as deleteRequestDraftRequest,
	getRequestDraft,
	putRequestDraft
} from '$lib/api/request-draft.api';
import type { RequestDraftPayload, RequestDraftResponse } from '$lib/types/request';
import { ApiError, type Result } from '$lib/types/result';
import { isValidSolicitationDraft } from '$lib/services/solicitation-draft.service';

const LOAD_ERROR = 'Não foi possível carregar o rascunho.';
const SAVE_ERROR = 'Não foi possível salvar o rascunho.';
const DISCARD_ERROR = 'Não foi possível descartar o rascunho.';

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function isValidResponse(value: unknown): value is RequestDraftResponse {
	if (!isRecord(value)) return false;
	if (value.draft !== null && !isValidSolicitationDraft(value.draft)) return false;
	return value.updatedAt === null || typeof value.updatedAt === 'string';
}

function toErrorResult(error: unknown, fallback: string): Result<never> {
	if (error instanceof ApiError) {
		return {
			ok: false,
			error: { status: error.status, code: error.code, fields: error.fields, message: fallback }
		};
	}

	return { ok: false, error: { message: fallback } };
}

export async function loadRequestDraft(
	fetchImpl?: typeof fetch
): Promise<Result<RequestDraftResponse>> {
	try {
		const response = await getRequestDraft(fetchImpl);
		if (!isValidResponse(response)) return { ok: false, error: { message: LOAD_ERROR } };
		return { ok: true, data: response };
	} catch (error) {
		return toErrorResult(error, LOAD_ERROR);
	}
}

export async function saveRequestDraft(
	draft: RequestDraftPayload
): Promise<Result<RequestDraftResponse>> {
	try {
		const response = await putRequestDraft(draft);
		if (!isValidResponse(response)) return { ok: false, error: { message: SAVE_ERROR } };
		return { ok: true, data: response };
	} catch (error) {
		return toErrorResult(error, SAVE_ERROR);
	}
}

export async function discardRequestDraft(): Promise<Result<void>> {
	try {
		await deleteRequestDraftRequest();
		return { ok: true, data: undefined };
	} catch (error) {
		return toErrorResult(error, DISCARD_ERROR);
	}
}
