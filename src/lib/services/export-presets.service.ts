import {
	createExportPreset as createExportPresetApi,
	deleteExportPreset as deleteExportPresetApi,
	listExportPresets as listExportPresetsApi
} from '$lib/api/export-presets.api';
import { validatePresetName } from '$lib/services/export-validation.service';
import { toResult } from '$lib/utils/api-error';
import type { CreateExportPresetInput, ExportPreset, ExportResource } from '$lib/types/export';
import type { ApiError, Result } from '$lib/types/result';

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
	return toResult(
		listExportPresetsApi(resource),
		(error) => resolvePresetError(error, 'Não foi possível carregar os presets.'),
		'Não foi possível conectar ao servidor.'
	);
}

export async function createExportPreset(
	input: CreateExportPresetInput
): Promise<Result<ExportPreset>> {
	const nameError = validatePresetName(input.name);
	if (nameError) {
		return { ok: false, error: { message: nameError } };
	}

	return toResult(
		createExportPresetApi({ ...input, name: input.name.trim() }),
		(error) => resolvePresetError(error, 'Não foi possível salvar o preset.'),
		'Não foi possível conectar ao servidor.'
	);
}

export async function deleteExportPreset(id: number): Promise<Result<void>> {
	return toResult(
		deleteExportPresetApi(id),
		(error) => resolvePresetError(error, 'Não foi possível excluir o preset.'),
		'Não foi possível conectar ao servidor.'
	);
}
