import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import ExportPdfButton from './ExportPdfButton.svelte';

describe('ExportPdfButton', () => {
	it('dispara a exportação com rótulo acessível por extenso', async () => {
		const onExport = vi.fn();
		render(ExportPdfButton, { props: { onExport } });

		const button = screen.getByRole('button', { name: /exportar pdf/i });
		expect(button).toHaveTextContent('Exportar PDF');
		await fireEvent.click(button);
		expect(onExport).toHaveBeenCalledTimes(1);
	});

	it('usa ariaLabel quando exibido somente como ícone', async () => {
		const onExport = vi.fn();
		render(ExportPdfButton, {
			props: {
				iconOnly: true,
				ariaLabel: 'Exportar PDF da solicitação MAAT-1',
				onExport
			}
		});

		const button = screen.getByRole('button', {
			name: 'Exportar PDF da solicitação MAAT-1'
		});
		expect(button).toHaveAttribute('title', 'Exportar PDF da solicitação MAAT-1');
		await fireEvent.click(button);
		expect(onExport).toHaveBeenCalledTimes(1);
	});

	it('fica desabilitado e ocupado enquanto gera o PDF', () => {
		const onExport = vi.fn();
		render(ExportPdfButton, { props: { loading: true, onExport } });

		const button = screen.getByRole('button', { name: /gerando pdf/i });
		expect(button).toBeDisabled();
		expect(button).toHaveAttribute('aria-busy', 'true');
		expect(onExport).not.toHaveBeenCalled();
	});
});
