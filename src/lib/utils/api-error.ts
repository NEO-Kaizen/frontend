import { ApiError, type Result } from '$lib/types/result';

export function isRetryableApiStatus(status: number): boolean {
	return status === 429 || status >= 500;
}

export function toApiFailure<T>(error: unknown): Result<T> {
	if (error instanceof ApiError) {
		return {
			ok: false,
			error: {
				status: error.status,
				retryable: isRetryableApiStatus(error.status),
				message: error.message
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

// Converte a promessa da camada api em `Result`: o erro da API recebe a
// mensagem escolhida pelo service (por `status`/`code`); falha de rede recebe
// `networkMessage`. Compartilhado pelos services de anexos e de acompanhamento.
export async function toResult<T>(
	promise: Promise<T>,
	messageFor: (error: ApiError) => string,
	networkMessage = 'Não foi possível conectar ao servidor.'
): Promise<Result<T>> {
	try {
		return { ok: true, data: await promise };
	} catch (error) {
		if (error instanceof ApiError) {
			return { ok: false, error: { status: error.status, message: messageFor(error) } };
		}
		return { ok: false, error: { message: networkMessage } };
	}
}
