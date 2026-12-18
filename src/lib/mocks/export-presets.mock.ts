import { getExportFields } from '$lib/constants/export-fields';
import { ApiError } from '$lib/types/result';
import type { CreateExportPresetInput, ExportPreset, ExportResource } from '$lib/types/export';

// Presets de exportação em memória — espelham o contrato de `/export-presets`
// (por usuário + recurso). Dados 100% fictícios.
const PRESET_NAME_MAX_LENGTH = 80;
const SEED_DATE = '2026-09-20T12:00:00.000Z';
let nextPresetId = 3;

const presets: ExportPreset[] = [
	{
		id: 1,
		resource: 'queue',
		name: 'Fila — prioridade alta',
		config: {
			filters: { priority: 'Alta' },
			fields: ['protocol', 'processName', 'status', 'priority', 'assignee', 'updatedAt']
		},
		createdAt: SEED_DATE,
		updatedAt: SEED_DATE
	},
	{
		id: 2,
		resource: 'audit_logs',
		name: 'Logs — solicitações',
		config: {
			filters: { entityType: 'request' },
			fields: [
				'audit_id',
				'occurred_at',
				'entity_type',
				'action_type',
				'actor_name',
				'entity_id',
				'change_origin'
			]
		},
		createdAt: SEED_DATE,
		updatedAt: SEED_DATE
	}
];

function clonePreset(preset: ExportPreset): ExportPreset {
	return structuredClone(preset);
}

export function listExportPresetsMock(resource: ExportResource): Promise<ExportPreset[]> {
	return Promise.resolve(
		presets
			.filter((preset) => preset.resource === resource)
			.sort((a, b) => a.name.localeCompare(b.name))
			.map(clonePreset)
	);
}

export function createExportPresetMock(input: CreateExportPresetInput): Promise<ExportPreset> {
	const name = input.name.trim();

	if (!name) {
		return Promise.reject(new ApiError(400, 'Nome é obrigatório.'));
	}

	if (name.length > PRESET_NAME_MAX_LENGTH) {
		return Promise.reject(
			new ApiError(400, `O nome do preset deve ter no máximo ${PRESET_NAME_MAX_LENGTH} caracteres.`)
		);
	}

	const allowed = new Set(getExportFields(input.resource).map((field) => field.key));
	const fields = input.config.fields ?? [];

	if (fields.some((field) => !allowed.has(field))) {
		return Promise.reject(new ApiError(400, 'Campos inválidos para o recurso informado.'));
	}

	const duplicated = presets.some(
		(preset) => preset.resource === input.resource && preset.name === name
	);

	if (duplicated) {
		return Promise.reject(
			new ApiError(409, 'Já existe um preset com esse nome para este recurso.')
		);
	}

	const now = new Date().toISOString();
	const preset: ExportPreset = {
		id: nextPresetId++,
		resource: input.resource,
		name,
		config: {
			filters: input.config.filters ?? {},
			fields
		},
		createdAt: now,
		updatedAt: now
	};

	presets.push(preset);
	return Promise.resolve(clonePreset(preset));
}

export function deleteExportPresetMock(id: number): Promise<void> {
	const index = presets.findIndex((preset) => preset.id === id);

	if (index === -1) {
		return Promise.reject(new ApiError(404, 'Preset não encontrado.'));
	}

	presets.splice(index, 1);
	return Promise.resolve();
}
