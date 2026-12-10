import {
	createExportPreset as createExportPresetApi,
	deleteExportPreset as deleteExportPresetApi,
	listExportPresets as listExportPresetsApi
} from '$lib/api/export-presets.api';
import { ApiError, type Result } from '$lib/types/result';
import type { CreateExportPresetInput, ExportPreset, ExportResource } from '$lib/types/export';

function resolvePresetError(error: ApiError, fallback: string): string {
	switch (error.status) {
		case 400:
			return error.message;
		case 403:
			return 'Seu perfil não possui permissão para gerenciar presets.';
		case 404:
			return 'Preset não encontrado. Atualize a lista.';
		case 409:
			return 'Já existe um preset com esse nome para este recurso.';
		default:
			return fallback;
	}
}

export async function listExportPresets(resource: ExportResource): Promise<Result<ExportPreset[]>> {
	try {
		return { ok: true, data: await listExportPresetsApi(resource) };
	} catch (error) {
		if (error instanceof ApiError) {
			return {
				ok: false,
				error: {
					status: error.status,
					message: resolvePresetError(error, 'Não foi possível carregar os presets.')
				}
			};
		}

		return { ok: false, error: { message: 'Não foi possível conectar ao servidor.' } };
	}
}

export async function createExportPreset(
	input: CreateExportPresetInput
): Promise<Result<ExportPreset>> {
	try {
		return { ok: true, data: await createExportPresetApi(input) };
	} catch (error) {
		if (error instanceof ApiError) {
			return {
				ok: false,
				error: {
					status: error.status,
					message: resolvePresetError(error, 'Não foi possível salvar o preset.')
				}
			};
		}

		return { ok: false, error: { message: 'Não foi possível conectar ao servidor.' } };
	}
}

export async function deleteExportPreset(id: number): Promise<Result<void>> {
	try {
		await deleteExportPresetApi(id);
		return { ok: true, data: undefined };
	} catch (error) {
		if (error instanceof ApiError) {
			return {
				ok: false,
				error: {
					status: error.status,
					message: resolvePresetError(error, 'Não foi possível excluir o preset.')
				}
			};
		}

		return { ok: false, error: { message: 'Não foi possível conectar ao servidor.' } };
	}
}
