import {
	getInternalRequestPdf,
	getRequesterRequestPdf,
	InvalidPdfResponseError
} from '$lib/api/request-pdf.api';
import type { FileDownload } from '$lib/types/attachment';
import type { RequesterIdentity } from '$lib/types/requester-tracking';
import { ApiError, type Result } from '$lib/types/result';

type StatusMessages = Partial<Record<number, string>>;

function toExportError(error: unknown, messages: StatusMessages): Result<FileDownload> {
	if (error instanceof InvalidPdfResponseError) {
		return {
			ok: false,
			error: {
				message: 'O servidor retornou um arquivo inválido. Tente novamente.'
			}
		};
	}

	if (error instanceof ApiError) {
		return {
			ok: false,
			error: {
				status: error.status,
				message: messages[error.status] ?? 'Não foi possível gerar o PDF da solicitação.'
			}
		};
	}

	return {
		ok: false,
		error: {
			message: 'Não foi possível conectar ao servidor para gerar o PDF.'
		}
	};
}

export async function exportRequesterRequestPdf(
	protocol: string,
	identity: RequesterIdentity | null = null
): Promise<Result<FileDownload>> {
	try {
		return {
			ok: true,
			data: await getRequesterRequestPdf(protocol, identity)
		};
	} catch (error) {
		return toExportError(error, {
			400: 'Não foi possível identificar a solicitação para exportação.',
			401: identity
				? 'Sua identidade não foi confirmada. Valide seus dados novamente.'
				: 'Sua sessão expirou. Entre novamente para exportar o PDF.',
			403: 'Você não tem permissão para exportar este PDF.',
			404: 'Solicitação não encontrada ou indisponível para exportação.'
		});
	}
}

export async function exportInternalRequestPdf(protocol: string): Promise<Result<FileDownload>> {
	try {
		return {
			ok: true,
			data: await getInternalRequestPdf(protocol)
		};
	} catch (error) {
		return toExportError(error, {
			400: 'Não foi possível identificar a solicitação para exportação.',
			401: 'Sua sessão expirou. Entre novamente para exportar o PDF.',
			403: 'Seu perfil não possui permissão para exportar o PDF interno.',
			404: 'Solicitação não encontrada.'
		});
	}
}
