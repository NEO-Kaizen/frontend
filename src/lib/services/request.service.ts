import {
	createRequest,
	getQueueMetrics as getQueueMetricsApi,
	getRequestByProtocol as getRequestByProtocolApi,
	getInternalRequest as getInternalRequestApi,
	listQueueRequests as listQueueRequestsApi,
	listRequests as listRequestsApi,
	updateInternalRequest as updateInternalRequestApi,
	updateRequesterRequest as updateRequesterRequestApi
} from '$lib/api/request.api';

import type { QueueMetricsResponse, QueueQuery, QueueResponse } from '$lib/types/queue';
import { ALLOWED_FILE_EXTENSIONS } from '$lib/types/request';
import type {
	CreateRequestPayload,
	CreateRequestResponse,
	ListRequestsQuery,
	PaginatedResponse,
	RequestDetail,
	RequestSummary,
	InternalRequestDetail,
	UpdateInternalRequestPayload,
	UpdateRequesterRequestPayload,
	RequesterUpdateResponse
} from '$lib/types/request';
import { ApiError, type Result } from '$lib/types/result';
import { isRetryableApiStatus } from '$lib/utils/api-error';
import { isProtocol, isValidEmail } from '$lib/utils/validations';

type SearchRequestsResult = Result<PaginatedResponse<RequestSummary>> | Result<RequestDetail>;

// Limites espelhados do contrato — o backend permanece a validação definitiva.
const MAX_FILES = 5;
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB
const ALLOWED_MIME_TYPES = [
	'application/pdf',
	'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // DOCX
	'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // XLSX
	'image/png',
	'image/jpeg'
];

function resolveRequestError(error: ApiError, fallback: string): string {
	switch (error.status) {
		case 401:
			return 'Sua sessão expirou. Entre novamente para continuar.';
		case 403:
			return 'Você não tem permissão para consultar estas solicitações.';
		case 404:
			return 'Solicitação não encontrada.';
		case 429:
			return 'Muitas consultas em sequência. Aguarde um momento.';
		default:
			return fallback;
	}
}

type MutationErrorMessages = {
	fallback: string;
	forbidden: string;
	notFound?: string;
};

function resolveMutationError(error: ApiError, messages: MutationErrorMessages): string {
	const { fallback, forbidden, notFound = 'Solicitação não encontrada.' } = messages;

	switch (error.status) {
		case 401:
			return 'Sua sessão expirou. Entre novamente para continuar.';
		case 403:
			return forbidden;
		case 404:
			return notFound;
		case 429:
			return 'Muitas tentativas. Aguarde um momento.';
		case 400:
		case 422:
			// 400/422 carregam validações de contrato; 5xx/transporte caem no fallback.
			return error.message || fallback;
		default:
			return fallback;
	}
}

export async function listRequests(
	query: ListRequestsQuery,
	fetchImpl?: typeof fetch
): Promise<Result<PaginatedResponse<RequestSummary>>> {
	try {
		const data = await listRequestsApi(query, fetchImpl);

		return {
			ok: true,
			data
		};
	} catch (error) {
		if (error instanceof ApiError) {
			return {
				ok: false,
				error: {
					status: error.status,
					retryable: isRetryableApiStatus(error.status),
					message: resolveRequestError(error, 'Não foi possível carregar as solicitações.')
				}
			};
		}

		return {
			ok: false,
			error: {
				retryable: true,
				message: 'Não foi possível conectar ao servidor.'
			}
		};
	}
}

export async function listQueueRequests(
	query: QueueQuery,
	fetchImpl?: typeof fetch
): Promise<Result<QueueResponse>> {
	try {
		const data = await listQueueRequestsApi(query, fetchImpl);

		return {
			ok: true,
			data
		};
	} catch (error) {
		if (error instanceof ApiError) {
			return {
				ok: false,
				error: {
					status: error.status,
					retryable: isRetryableApiStatus(error.status),
					message: resolveRequestError(error, 'Não foi possível carregar a fila centralizada.')
				}
			};
		}

		return {
			ok: false,
			error: {
				retryable: true,
				message: 'Não foi possível conectar ao servidor.'
			}
		};
	}
}

export async function getQueueMetrics(
	fetchImpl?: typeof fetch
): Promise<Result<QueueMetricsResponse>> {
	try {
		const data = await getQueueMetricsApi(fetchImpl);

		return {
			ok: true,
			data
		};
	} catch (error) {
		if (error instanceof ApiError) {
			return {
				ok: false,
				error: {
					status: error.status,
					retryable: isRetryableApiStatus(error.status),
					message: resolveRequestError(error, 'Não foi possível carregar as métricas da fila.')
				}
			};
		}

		return {
			ok: false,
			error: {
				retryable: true,
				message: 'Não foi possível conectar ao servidor.'
			}
		};
	}
}

export async function getRequestByProtocol(
	protocol: string,
	fetchImpl?: typeof fetch
): Promise<Result<RequestDetail>> {
	try {
		const data = await getRequestByProtocolApi(protocol, fetchImpl);

		return {
			ok: true,
			data
		};
	} catch (error) {
		if (error instanceof ApiError) {
			return {
				ok: false,
				error: {
					status: error.status,
					retryable: isRetryableApiStatus(error.status),
					message: resolveRequestError(error, 'Não foi possível carregar a solicitação.')
				}
			};
		}

		return {
			ok: false,
			error: {
				retryable: true,
				message: 'Não foi possível conectar ao servidor.'
			}
		};
	}
}

export async function getInternalRequest(
	protocol: string,
	fetchImpl?: typeof fetch
): Promise<Result<InternalRequestDetail>> {
	try {
		const data = await getInternalRequestApi(protocol, fetchImpl);
		return { ok: true, data };
	} catch (error) {
		if (error instanceof ApiError) {
			return {
				ok: false,
				error: {
					status: error.status,
					retryable: isRetryableApiStatus(error.status),
					message: resolveRequestError(error, 'Não foi possível carregar a solicitação.')
				}
			};
		}
		return {
			ok: false,
			error: { retryable: true, message: 'Não foi possível conectar ao servidor.' }
		};
	}
}

export async function updateInternalRequest(
	protocol: string,
	payload: UpdateInternalRequestPayload,
	fetchImpl?: typeof fetch
): Promise<Result<InternalRequestDetail>> {
	try {
		const data = await updateInternalRequestApi(protocol, payload, fetchImpl);
		return { ok: true, data };
	} catch (error) {
		if (error instanceof ApiError) {
			const message = resolveMutationError(error, {
				fallback: 'Não foi possível salvar as alterações.',
				forbidden: 'Você não tem permissão para editar esta solicitação.'
			});
			return {
				ok: false,
				error: {
					status: error.status,
					retryable: isRetryableApiStatus(error.status),
					message
				}
			};
		}
		return {
			ok: false,
			error: { retryable: true, message: 'Não foi possível salvar as alterações.' }
		};
	}
}

export async function updateRequesterRequest(
	protocol: string,
	payload: UpdateRequesterRequestPayload,
	fetchImpl?: typeof fetch,
	files: File[] = []
): Promise<Result<RequesterUpdateResponse>> {
	const validation = validateRequesterEditFiles(files, 0);
	if (validation) {
		return {
			ok: false,
			error: { ...validation, retryable: false }
		};
	}

	try {
		const data = await updateRequesterRequestApi(protocol, payload, fetchImpl, files);
		return { ok: true, data };
	} catch (error) {
		if (error instanceof ApiError) {
			let message: string;
			switch (error.status) {
				case 422:
					message =
						error.code === 'rf27_not_eligible'
							? 'Esta solicitação não pode mais ser editada'
							: error.message;
					break;
				case 404:
					message = 'Solicitação não encontrada.';
					break;
				case 400:
					message = error.message || 'Não foi possível salvar as alterações.';
					break;
				default:
					message = resolveMutationError(error, {
						fallback: 'Não foi possível salvar as alterações.',
						forbidden: 'Você não tem permissão para editar esta solicitação.'
					});
			}
			return {
				ok: false,
				error: {
					status: error.status,
					code: error.code,
					...(error.fields ? { fields: error.fields } : {}),
					retryable: isRetryableApiStatus(error.status),
					message
				}
			};
		}
		return {
			ok: false,
			error: { retryable: true, message: 'Não foi possível salvar as alterações.' }
		};
	}
}

/**
 * Busca uma solicitação pelo protocolo ou pelo e-mail.
 *
 * Se o valor informado for um protocolo, a busca é feita pelo protocolo.
 * Caso contrário, a busca é feita pelo e-mail.
 *
 * O protocolo é validado apenas pela estrutura (prefixo + blocos), sem
 * restringir ao `protocolMask` configurado.
 */
export async function searchRequests(value: string): Promise<SearchRequestsResult> {
	const normalizedValue = value.trim();

	if (!normalizedValue) {
		return {
			ok: false,
			error: {
				retryable: false,
				message: 'Informe um protocolo ou e-mail.'
			}
		};
	}

	if (isProtocol(normalizedValue)) {
		return getRequestByProtocol(normalizedValue);
	}

	if (isValidEmail(normalizedValue)) {
		return listRequests({
			email: normalizedValue
		});
	}

	return {
		ok: false,
		error: {
			retryable: false,
			message: 'Informe um protocolo ou e-mail válido.'
		}
	};
}

export async function submitDemand(
	payload: CreateRequestPayload,
	files: File[] = []
): Promise<Result<CreateRequestResponse>> {
	const validation = validateFiles(files);

	if (validation) {
		return {
			ok: false,
			error: { ...validation, retryable: false }
		};
	}

	try {
		const data = await createRequest(payload, files);

		return {
			ok: true,
			data
		};
	} catch (error) {
		if (error instanceof ApiError) {
			return {
				ok: false,
				error: {
					status: error.status,
					retryable: isRetryableApiStatus(error.status),
					message: resolveMutationError(error, {
						fallback: 'Não foi possível enviar a solicitação.',
						forbidden: 'Você não tem permissão para enviar esta solicitação.',
						notFound: 'Não foi possível enviar a solicitação.'
					})
				}
			};
		}

		return {
			ok: false,
			error: {
				retryable: true,
				message: 'Não foi possível conectar ao servidor.'
			}
		};
	}
}

function validateFiles(files: File[]): { message: string } | null {
	if (files.length > MAX_FILES) {
		return {
			message: `Envie no máximo ${MAX_FILES} anexos.`
		};
	}

	for (const file of files) {
		if (file.size > MAX_FILE_SIZE_BYTES) {
			return {
				message: `O arquivo "${file.name}" excede 10MB.`
			};
		}

		if (!ALLOWED_MIME_TYPES.includes(file.type)) {
			return {
				message: `Formato não permitido: "${file.name}". Use PDF, DOCX, XLSX, PNG ou JPG.`
			};
		}
	}

	return null;
}

export function validateRequesterEditFiles(
	files: File[],
	existingAttachmentCount: number
): { message: string } | null {
	if (files.length > 0 && existingAttachmentCount + files.length > MAX_FILES) {
		return { message: `Máximo de ${MAX_FILES} anexos por solicitação.` };
	}

	for (const file of files) {
		const extension = `.${file.name.split('.').pop()?.toLowerCase()}`;
		if (!(ALLOWED_FILE_EXTENSIONS as readonly string[]).includes(extension)) {
			return {
				message: `Formato não permitido: "${file.name}". Use PDF, DOCX, XLSX, PNG ou JPG.`
			};
		}
	}

	return validateFiles(files);
}
