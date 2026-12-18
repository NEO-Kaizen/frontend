import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ExportDialog from './ExportDialog.svelte';
import type { ExportFilterField, ExportPreset } from '$lib/types/export';

const presetServices = vi.hoisted(() => ({
	listExportPresets: vi.fn(),
	createExportPreset: vi.fn(),
	deleteExportPreset: vi.fn()
}));

vi.mock('$lib/services/export-presets.service', () => presetServices);

const downloads = vi.hoisted(() => ({ startDownload: vi.fn() }));
vi.mock('$lib/utils/download', () => downloads);

const queuePreset: ExportPreset = {
	id: 7,
	resource: 'queue',
	name: 'Preset Alta',
	config: { filters: { priority: 'Alta' }, fields: ['protocol'] },
	createdAt: '2026-12-10T12:00:00.000Z',
	updatedAt: '2026-12-10T12:00:00.000Z'
};

const filterFields: ExportFilterField[] = [
	{
		key: 'priority',
		label: 'Prioridade',
		kind: 'select',
		options: [
			{ value: 'all', label: 'Todas' },
			{ value: 'Alta', label: 'Alta' },
			{ value: 'Baixa', label: 'Baixa' }
		]
	}
];

describe('ExportDialog', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		presetServices.listExportPresets.mockResolvedValue({ ok: true, data: [queuePreset] });
	});

	function renderDialog(
		onExport = vi.fn().mockResolvedValue({
			ok: true,
			data: { blob: new Blob(['xlsx']), filename: 'solicitacoes.xlsx' }
		})
	) {
		const onclose = vi.fn();

		render(ExportDialog, {
			props: {
				resource: 'queue',
				canViewSensitiveFields: false,
				filterFields,
				initialFilters: { priority: 'all' },
				onExport,
				onclose
			}
		});

		return { onExport, onclose };
	}

	async function applyQueuePreset(): Promise<void> {
		await waitFor(() => {
			expect(screen.getByRole('option', { name: 'Preset Alta' })).toBeInTheDocument();
		});

		await fireEvent.change(screen.getByRole('combobox', { name: 'Preset' }), {
			target: { value: '7' }
		});

		await waitFor(() => {
			expect(screen.getByRole('combobox', { name: 'Prioridade' })).toHaveValue('Alta');
		});
	}

	it('envia presetId e filtros do preset ao exportar', async () => {
		const { onExport } = renderDialog();

		await applyQueuePreset();
		await fireEvent.click(screen.getByRole('button', { name: /Exportar Excel/i }));

		await waitFor(() => {
			expect(onExport).toHaveBeenCalledWith({
				filters: { priority: 'Alta' },
				fields: ['protocol'],
				presetId: 7
			});
		});
		expect(downloads.startDownload).toHaveBeenCalledWith(expect.any(Blob), 'solicitacoes.xlsx');
	});

	it('limpa o preset ao alterar filtro manualmente, para o filtro limpo valer na exportação', async () => {
		const { onExport } = renderDialog();

		await applyQueuePreset();
		await fireEvent.change(screen.getByRole('combobox', { name: 'Prioridade' }), {
			target: { value: 'all' }
		});

		await waitFor(() => {
			expect(screen.getByRole('combobox', { name: 'Preset' })).toHaveValue('none');
		});

		await fireEvent.click(screen.getByRole('button', { name: /Exportar Excel/i }));

		await waitFor(() => {
			expect(onExport).toHaveBeenCalledWith({
				filters: {},
				fields: ['protocol'],
				presetId: undefined
			});
		});
	});
});
