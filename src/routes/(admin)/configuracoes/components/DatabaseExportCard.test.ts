import { fireEvent, render, screen } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	exportDatabaseSchema: vi.fn(),
	startDownload: vi.fn(),
	notifyError: vi.fn(),
	toastAdd: vi.fn()
}));
vi.mock('$lib/services/database-schema.service', () => ({
	exportDatabaseSchema: mocks.exportDatabaseSchema
}));
vi.mock('$lib/utils/download', () => ({ startDownload: mocks.startDownload }));
vi.mock('$lib/utils/feedback', () => ({ notifyError: mocks.notifyError }));
vi.mock('$lib/states/toast.svelte', () => ({ toastState: { add: mocks.toastAdd } }));

import DatabaseExportCard from './DatabaseExportCard.svelte';

describe('DatabaseExportCard', () => {
	beforeEach(() => vi.clearAllMocks());

	it('exibe a ação, bloqueia cliques repetidos e inicia o download', async () => {
		let finish!: (value: { ok: true; data: { blob: Blob; filename: string } }) => void;
		mocks.exportDatabaseSchema.mockReturnValue(
			new Promise((resolve) => {
				finish = resolve;
			})
		);
		render(DatabaseExportCard);
		expect(screen.getByText('Exportação do banco de dados')).toBeTruthy();
		const button = screen.getByRole('button', { name: /Exportar schema/i });
		await fireEvent.click(button);
		await fireEvent.click(button);
		expect(mocks.exportDatabaseSchema).toHaveBeenCalledTimes(1);
		expect(button).toHaveAttribute('aria-busy', 'true');

		finish({ ok: true, data: { blob: new Blob(['sql']), filename: 'schema.sql' } });
		await vi.waitFor(() =>
			expect(mocks.startDownload).toHaveBeenCalledWith(expect.any(Blob), 'schema.sql')
		);
		expect(mocks.toastAdd).toHaveBeenCalledWith(
			'O download do schema do banco foi iniciado.',
			'success'
		);
		expect(button).toHaveAttribute('aria-busy', 'false');
	});

	it('mostra o erro retornado pelo service', async () => {
		mocks.exportDatabaseSchema.mockResolvedValue({ ok: false, error: { message: 'Sem acesso.' } });
		render(DatabaseExportCard);
		await fireEvent.click(screen.getByRole('button', { name: /Exportar schema/i }));
		expect(mocks.notifyError).toHaveBeenCalledWith('Sem acesso.');
		expect(mocks.startDownload).not.toHaveBeenCalled();
	});
});
