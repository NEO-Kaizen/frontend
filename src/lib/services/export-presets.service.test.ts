import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '$lib/types/result';
import {
	validateExportSelection,
	validatePresetDraft,
	validatePresetName
} from './export-validation.service';

const api = vi.hoisted(() => ({
	listExportPresets: vi.fn(),
	createExportPreset: vi.fn(),
	deleteExportPreset: vi.fn()
}));
vi.mock('$lib/api/export-presets.api', () => api);

import {
	createExportPreset,
	deleteExportPreset,
	listExportPresets
} from './export-presets.service';

describe('export-validation.service', () => {
	it('valida nome de preset e seleção de campos', () => {
		expect(validatePresetName('')).toBe('Informe um nome para o preset.');
		expect(validatePresetName('   ')).toBe('Informe um nome para o preset.');
		expect(validatePresetName('a'.repeat(81))).toContain('80 caracteres');
		expect(validatePresetName('Fila Alta')).toBeNull();

		expect(validatePresetDraft({ name: 'Fila Alta', fields: [] })).toBe(
			'Selecione ao menos um campo para salvar o preset.'
		);
		expect(validatePresetDraft({ name: 'Fila Alta', fields: ['protocol'] })).toBeNull();
		expect(validateExportSelection([])).toBe('Selecione ao menos um campo para exportar.');
		expect(validateExportSelection(['protocol'])).toBeNull();
	});
});

describe('export-presets.service', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('mapeia erros de listagem por status e conectividade', async () => {
		api.listExportPresets.mockRejectedValueOnce(new ApiError(403, 'negado'));
		expect(await listExportPresets('queue')).toEqual({
			ok: false,
			error: {
				status: 403,
				message: 'Seu perfil não possui permissão para gerenciar presets.'
			}
		});

		api.listExportPresets.mockRejectedValueOnce(new Error('offline'));
		expect(await listExportPresets('queue')).toEqual({
			ok: false,
			error: { message: 'Não foi possível conectar ao servidor.' }
		});
	});

	it('mapeia conflito e validação ao criar preset', async () => {
		api.createExportPreset.mockRejectedValueOnce(new ApiError(409, 'duplicado'));
		expect(
			await createExportPreset({
				resource: 'queue',
				name: 'Fila Alta',
				config: { fields: ['protocol'] }
			})
		).toEqual({
			ok: false,
			error: {
				status: 409,
				message: 'Já existe um preset com esse nome para este recurso.'
			}
		});

		api.createExportPreset.mockRejectedValueOnce(new ApiError(400, 'Campos inválidos.'));
		const invalid = await createExportPreset({
			resource: 'queue',
			name: 'Fila Alta',
			config: { fields: ['protocol'] }
		});
		expect(invalid).toMatchObject({
			ok: false,
			error: { status: 400, message: 'Campos inválidos.' }
		});
	});

	it('valida nome antes de chamar a API e envia nome com trim', async () => {
		const blank = await createExportPreset({
			resource: 'queue',
			name: '   ',
			config: { fields: ['protocol'] }
		});
		expect(blank).toEqual({
			ok: false,
			error: { message: 'Informe um nome para o preset.' }
		});
		expect(api.createExportPreset).not.toHaveBeenCalled();

		const preset = {
			id: 1,
			resource: 'queue' as const,
			name: 'Fila Alta',
			config: { fields: ['protocol'] },
			createdAt: '2026-12-18T00:00:00.000Z',
			updatedAt: '2026-12-18T00:00:00.000Z'
		};
		api.createExportPreset.mockResolvedValueOnce(preset);
		const created = await createExportPreset({
			resource: 'queue',
			name: '  Fila Alta  ',
			config: { fields: ['protocol'] }
		});
		expect(created).toEqual({ ok: true, data: preset });
		expect(api.createExportPreset).toHaveBeenCalledWith({
			resource: 'queue',
			name: 'Fila Alta',
			config: { fields: ['protocol'] }
		});
	});

	it('mapeia erro de exclusão', async () => {
		api.deleteExportPreset.mockRejectedValueOnce(new ApiError(404, 'não encontrado'));
		expect(await deleteExportPreset(99)).toEqual({
			ok: false,
			error: {
				status: 404,
				message: 'Preset não encontrado. Atualize a lista.'
			}
		});

		api.deleteExportPreset.mockResolvedValueOnce(undefined);
		expect(await deleteExportPreset(1)).toEqual({ ok: true, data: undefined });
	});
});
