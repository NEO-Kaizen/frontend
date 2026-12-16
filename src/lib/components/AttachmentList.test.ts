import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AttachmentListItem } from '$lib/types/attachment';

const { saveAttachment, saveAttachmentsArchive } = vi.hoisted(() => ({
	saveAttachment: vi.fn(),
	saveAttachmentsArchive: vi.fn()
}));

vi.mock('$lib/services/attachment.service', () => ({ saveAttachment, saveAttachmentsArchive }));
vi.mock('$lib/utils/api-assets', () => ({
	resolveApiAssetUrl: (url?: string | null) => (url ? `http://api.test${url}` : null)
}));

const { default: AttachmentList } = await import('./AttachmentList.svelte');

const PROTOCOL = 'MAAT-8K3P-9X2M';

const downloadable: AttachmentListItem = {
	key: 'a1',
	fileName: 'relatorio.pdf',
	mimeType: 'application/pdf',
	sizeBytes: 2048,
	downloadUrl: `/requests/${PROTOCOL}/attachments/a1`,
	canDownload: true
};

const unavailable: AttachmentListItem = {
	key: 'a2',
	fileName: 'planilha.xlsx',
	mimeType: 'application/vnd.ms-excel',
	sizeBytes: 512,
	downloadUrl: null,
	canDownload: false
};

beforeEach(() => {
	vi.clearAllMocks();
});

describe('AttachmentList (RF09)', () => {
	it('sem anexos: mostra o estado vazio e nenhuma ação', () => {
		render(AttachmentList, { props: { protocol: PROTOCOL, attachments: [] } });

		expect(screen.getByText(/Nenhum anexo enviado/)).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: /Baixar todos/ })).not.toBeInTheDocument();
	});

	it('Visualizar abre a rota da API em nova aba com disposition=inline', () => {
		render(AttachmentList, { props: { protocol: PROTOCOL, attachments: [downloadable] } });

		const link = screen.getByRole('link', { name: 'Visualizar relatorio.pdf em nova aba' });
		expect(link).toHaveAttribute(
			'href',
			`http://api.test/requests/${PROTOCOL}/attachments/a1?disposition=inline`
		);
		expect(link).toHaveAttribute('target', '_blank');
	});

	it('Baixar por arquivo usa o downloadUrl e o nome do anexo', async () => {
		saveAttachment.mockResolvedValueOnce(true);
		render(AttachmentList, { props: { protocol: PROTOCOL, attachments: [downloadable] } });

		await fireEvent.click(screen.getByRole('button', { name: 'Baixar relatorio.pdf' }));

		await waitFor(() =>
			expect(saveAttachment).toHaveBeenCalledWith(downloadable.downloadUrl, 'relatorio.pdf')
		);
	});

	it('Baixar todos (.zip) baixa o ZIP da solicitação', async () => {
		saveAttachmentsArchive.mockResolvedValueOnce(true);
		render(AttachmentList, { props: { protocol: PROTOCOL, attachments: [downloadable] } });

		await fireEvent.click(screen.getByRole('button', { name: /Baixar todos os anexos/ }));

		await waitFor(() => expect(saveAttachmentsArchive).toHaveBeenCalledWith(PROTOCOL));
	});

	it('sem permissão de download: mostra "Download indisponível" e esconde o ZIP', () => {
		render(AttachmentList, { props: { protocol: PROTOCOL, attachments: [unavailable] } });

		expect(screen.getByRole('button', { name: 'Download indisponível' })).toBeDisabled();
		expect(screen.queryByRole('button', { name: /Baixar todos/ })).not.toBeInTheDocument();
		expect(screen.queryByRole('link', { name: /Visualizar/ })).not.toBeInTheDocument();
	});
});

describe('AttachmentList — exclusão mútua entre ZIP e download individual', () => {
	it('não inicia download individual enquanto o ZIP está em andamento', async () => {
		let resolveArchive: (value: boolean) => void = () => {};
		saveAttachmentsArchive.mockImplementationOnce(
			() => new Promise<boolean>((resolve) => (resolveArchive = resolve))
		);
		render(AttachmentList, { props: { protocol: PROTOCOL, attachments: [downloadable] } });

		await fireEvent.click(screen.getByRole('button', { name: /Baixar todos os anexos/ }));
		expect(screen.getByRole('button', { name: 'Baixar relatorio.pdf' })).toBeDisabled();

		await fireEvent.click(screen.getByRole('button', { name: 'Baixar relatorio.pdf' }));
		expect(saveAttachment).not.toHaveBeenCalled();

		resolveArchive(true);
		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Baixar relatorio.pdf' })).toBeEnabled()
		);
	});

	it('não inicia o ZIP enquanto um download individual está em andamento', async () => {
		let resolveFile: (value: boolean) => void = () => {};
		saveAttachment.mockImplementationOnce(
			() => new Promise<boolean>((resolve) => (resolveFile = resolve))
		);
		render(AttachmentList, { props: { protocol: PROTOCOL, attachments: [downloadable] } });

		await fireEvent.click(screen.getByRole('button', { name: 'Baixar relatorio.pdf' }));
		const zipButton = screen.getByRole('button', { name: /Baixar todos os anexos/ });
		expect(zipButton).toBeDisabled();

		await fireEvent.click(zipButton);
		expect(saveAttachmentsArchive).not.toHaveBeenCalled();

		resolveFile(true);
		await waitFor(() => expect(zipButton).toBeEnabled());
	});
});
