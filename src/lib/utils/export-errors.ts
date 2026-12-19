import type { ApiError } from '$lib/types/result';

export const PRESET_NOT_FOUND_MESSAGE =
	'Preset não encontrado. Atualize a lista e tente novamente.';

/** Mensagens amigáveis compartilhadas pelas exportações XLSX. */
export function resolveExportError(
	error: ApiError,
	forbiddenMessage: string,
	fallbackMessage: string
): string {
	switch (error.status) {
		case 400:
			return error.message;
		case 403:
			return forbiddenMessage;
		case 404:
			return PRESET_NOT_FOUND_MESSAGE;
		default:
			return fallbackMessage;
	}
}
