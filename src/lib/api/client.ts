import { browser } from '$app/environment';
import { env } from '$env/dynamic/public';
import type { RequesterIdentity } from '$lib/types/requester-tracking';
import { ApiError } from '$lib/types/result';
import { notifyIfSessionExpired } from '$lib/utils/session-events';

const PUBLIC_API_URL = env.PUBLIC_API_URL?.replace(/\/$/, '');

if (!PUBLIC_API_URL) {
	throw new Error('PUBLIC_API_URL não está definida no ambiente.');
}

function resolvePublicApiUrl(path: string): string {
	if (!path.startsWith('/')) {
		throw new Error('O caminho da API deve começar com "/".');
	}

	return `${PUBLIC_API_URL}${path}`;
}

// No servidor, o fetch global não carrega o cookie da página: o fetch
// credentialed é o fornecido ao `load` (event.fetch). Se um caminho de SSR
// esquecer de repassá-lo, falha explicitamente em vez de perder a sessão.
function resolveFetch(fetchImpl?: typeof fetch): typeof fetch {
	if (fetchImpl) return fetchImpl;
	if (browser) return fetch;

	const error = new Error(
		'apiClient no servidor requer o fetch do load (event.fetch). ' +
			'Repasse o fetch do load pela cadeia service → api.'
	);

	// Os services capturam o erro e devolvem mensagem amigável; o log garante
	// que a causa (fetch esquecido em um load) não passe despercebida em dev.
	console.error(error);

	throw error;
}

// Transporte do solicitante público (contrato Pendências por campo v0.5 §2):
// header `X-Requester-Identity` com nome+e-mail (o protocolo vai no path). O
// fluxo autenticado passa `null` e usa o cookie de sessão
// (`credentials: "include"` abaixo). Único construtor do header — as APIs de
// tracking e de pendências reutilizam este.
export function requesterIdentityHeaders(
	identity: RequesterIdentity | null | undefined
): Record<string, string> {
	if (!identity) return {};
	return {
		'X-Requester-Identity': JSON.stringify({ name: identity.name, email: identity.email })
	};
}

// Requisições que precisam consumir corpo/headers fora do JSON padrão (como
// downloads) usam esta função e preservam o mesmo tratamento de sessão/erro.
export async function apiFetch(
	path: string,
	options: RequestInit = {},
	fetchImpl?: typeof fetch
): Promise<Response> {
	const doFetch = resolveFetch(fetchImpl);
	const isMultipart = options.body instanceof FormData;

	const response = await doFetch(resolvePublicApiUrl(path), {
		credentials: 'include',
		...options,
		headers: {
			...(isMultipart ? undefined : { 'Content-Type': 'application/json' }),
			...options.headers
		}
	});

	if (!response.ok) {
		const { message, code, fields } = await readErrorBody(response);
		notifyIfSessionExpired(response.status, code);
		throw new ApiError(response.status, message, code, fields);
	}

	return response;
}

// Nome do arquivo de um download (`Content-Disposition: ...; filename="x.csv"`).
export function readDownloadFilename(response: Response, fallback: string): string {
	const disposition = response.headers.get('content-disposition');
	const match = disposition?.match(/filename="([^"]+)"/i);
	return match?.[1] ?? fallback;
}

// FormData sem Content-Type: o browser gera o boundary do multipart.
export async function apiClient<T>(
	path: string,
	options: RequestInit = {},
	fetchImpl?: typeof fetch
): Promise<T> {
	const response = await apiFetch(path, options, fetchImpl);

	if (response.status === 204) {
		return undefined as T;
	}

	return (await response.json()) as T;
}

const DEFAULT_ERROR_MESSAGE = 'Não foi possível concluir a operação.';

async function readErrorBody(
	response: Response
): Promise<{ message: string; code?: string; fields?: Record<string, string> }> {
	try {
		const body = (await response.json()) as {
			message?: string;
			error?: string;
			code?: unknown;
			fields?: unknown;
		};
		const fields =
			typeof body.fields === 'object' &&
			body.fields !== null &&
			!Array.isArray(body.fields) &&
			Object.values(body.fields).every((value) => typeof value === 'string')
				? (body.fields as Record<string, string>)
				: undefined;

		return {
			message: body.message || body.error || DEFAULT_ERROR_MESSAGE,
			code: typeof body.code === 'string' ? body.code : undefined,
			fields
		};
	} catch {
		return { message: DEFAULT_ERROR_MESSAGE };
	}
}
