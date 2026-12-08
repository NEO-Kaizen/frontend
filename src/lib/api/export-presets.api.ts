import { apiClient } from './client';
import { MOCK_DOMAINS } from '$lib/mocks';
import type { CreateExportPresetInput, ExportPreset, ExportResource } from '$lib/types/export';

const EXPORT_PRESETS_PATH = '/export-presets';

export async function listExportPresets(resource: ExportResource): Promise<ExportPreset[]> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.exportPresets) {
		const { listExportPresetsMock } = await import('$lib/mocks/export-presets.mock');
		return listExportPresetsMock(resource);
	}

	const response = await apiClient<{ items: ExportPreset[] }>(
		`${EXPORT_PRESETS_PATH}?resource=${resource}`
	);

	return response.items;
}

export async function createExportPreset(input: CreateExportPresetInput): Promise<ExportPreset> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.exportPresets) {
		const { createExportPresetMock } = await import('$lib/mocks/export-presets.mock');
		return createExportPresetMock(input);
	}

	return apiClient<ExportPreset>(EXPORT_PRESETS_PATH, {
		method: 'POST',
		body: JSON.stringify(input)
	});
}

export async function deleteExportPreset(id: number): Promise<void> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.exportPresets) {
		const { deleteExportPresetMock } = await import('$lib/mocks/export-presets.mock');
		return deleteExportPresetMock(id);
	}

	await apiClient<void>(`${EXPORT_PRESETS_PATH}/${id}`, { method: 'DELETE' });
}
