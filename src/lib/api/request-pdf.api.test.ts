import { beforeEach, describe, expect, it, vi } from 'vitest';

const client = vi.hoisted(() => ({
	apiFetch: vi.fn(),
	requesterIdentityHeaders: vi.fn((identity: { name: string; email: string } | null) =>
		identity ? { 'X-Requester-Identity': JSON.stringify(identity) } : {}
	)
}));

vi.mock('./client', () => client);
vi.mock('$lib/mocks', () => ({ MOCK_DOMAINS: null }));

import {
	getInternalRequestPdf,
	getRequesterRequestPdf,
	InvalidPdfResponseError
} from './request-pdf.api';

// jsdom não implementa `Blob.text()`; o blob devolvido pela API precisa
// expor `slice().text()` para validar a assinatura do PDF.
function blobWithText(content: string, type: string): Blob {
	const blob = new Blob([content], { type });

	if (typeof blob.text !== 'function') {
		Object.defineProperty(blob, 'slice', {
			value: (start: number, end: number) => ({ text: async () => content.slice(start, end) })
		});
	}

	return blob;
}

function pdfResponse({
	contentType = 'application/pdf',
	blobContentType = contentType,
	signature = '%PDF-1.4',
	filename
}: {
	contentType?: string;
	blobContentType?: string;
	signature?: string;
	filename?: string;
} = {}): Response {
	return {
		headers: {
			get: (name: string) => {
				if (name.toLowerCase() === 'content-type') return contentType;
				if (name.toLowerCase() === 'content-disposition' && filename) {
					return `attachment; filename="${filename}"`;
				}
				return null;
			}
		},
		blob: async () => blobWithText(signature, blobContentType)
	} as unknown as Response;
}

describe('request-pdf.api', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		client.apiFetch.mockResolvedValue(pdfResponse({ filename: 'solicitacao-MAAT-1.pdf' }));
	});

	it('busca o PDF interno no path protegido e lê o nome do arquivo', async () => {
		const result = await getInternalRequestPdf('MAAT-2026/1');

		expect(client.apiFetch).toHaveBeenCalledWith('/reports/request/internal/MAAT-2026%2F1/pdf');
		expect(result.filename).toBe('solicitacao-MAAT-1.pdf');
		expect(result.blob.type).toBe('application/pdf');
	});

	it('envia a identidade do solicitante como header no PDF público', async () => {
		const identity = {
			protocol: 'MAAT-1',
			name: 'Maria Silva',
			email: 'maria@example.com',
			verifiedAt: '2026-12-18T12:00:00.000Z'
		};

		await getRequesterRequestPdf('MAAT-1', identity);

		expect(client.apiFetch).toHaveBeenCalledWith('/reports/request/protocol/MAAT-1/pdf', {
			headers: client.requesterIdentityHeaders(identity)
		});
		expect(client.requesterIdentityHeaders).toHaveBeenCalledWith(identity);
	});

	it('usa o nome padrão quando a API não envia Content-Disposition', async () => {
		client.apiFetch.mockResolvedValue(pdfResponse());

		const result = await getInternalRequestPdf('MAAT-1');

		expect(result.filename).toBe('relatorio-solicitacao-MAAT-1.pdf');
	});

	it('rejeita resposta com Content-Type diferente de PDF', async () => {
		client.apiFetch.mockResolvedValue(pdfResponse({ contentType: 'application/json' }));

		await expect(getInternalRequestPdf('MAAT-1')).rejects.toBeInstanceOf(InvalidPdfResponseError);
	});

	it('rejeita blob sem a assinatura %PDF-', async () => {
		client.apiFetch.mockResolvedValue(pdfResponse({ signature: '<html>erro</html>' }));

		await expect(getRequesterRequestPdf('MAAT-1')).rejects.toBeInstanceOf(InvalidPdfResponseError);
	});

	it('rejeita blob com tipo inválido mesmo quando o header está correto', async () => {
		client.apiFetch.mockResolvedValue(
			pdfResponse({ blobContentType: 'text/plain', signature: '%PDF-1.4' })
		);

		await expect(getInternalRequestPdf('MAAT-1')).rejects.toBeInstanceOf(InvalidPdfResponseError);
	});
});
