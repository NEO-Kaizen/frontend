import { beforeEach, describe, expect, it, vi } from 'vitest';

const pdfApi = vi.hoisted(() => {
	class InvalidPdfResponseError extends Error {
		constructor() {
			super('PDF inválido');
			this.name = 'InvalidPdfResponseError';
		}
	}

	return {
		getInternalRequestPdf: vi.fn(),
		getRequesterRequestPdf: vi.fn(),
		InvalidPdfResponseError
	};
});

vi.mock('$lib/api/request-pdf.api', () => pdfApi);

import { ApiError } from '$lib/types/result';
import { exportInternalRequestPdf, exportRequesterRequestPdf } from './request-pdf.service';

const download = { blob: new Blob(['%PDF-1.4']), filename: 'solicitacao.pdf' };
const identity = {
	protocol: 'MAAT-1',
	name: 'Maria Silva',
	email: 'maria@example.com',
	verifiedAt: '2026-12-18T12:00:00.000Z'
};

describe('request-pdf.service', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		pdfApi.getInternalRequestPdf.mockResolvedValue(download);
		pdfApi.getRequesterRequestPdf.mockResolvedValue(download);
	});

	it('devolve o download interno em caso de sucesso', async () => {
		await expect(exportInternalRequestPdf('MAAT-1')).resolves.toEqual({
			ok: true,
			data: download
		});
		expect(pdfApi.getInternalRequestPdf).toHaveBeenCalledWith('MAAT-1');
	});

	it('repassa a identidade ao PDF do solicitante', async () => {
		await exportRequesterRequestPdf('MAAT-1', identity);

		expect(pdfApi.getRequesterRequestPdf).toHaveBeenCalledWith('MAAT-1', identity);
	});

	it('distingue 401 de sessão expirada e 403 sem permissão no fluxo interno', async () => {
		pdfApi.getInternalRequestPdf
			.mockRejectedValueOnce(new ApiError(401, 'unauthorized'))
			.mockRejectedValueOnce(new ApiError(403, 'forbidden'));

		const expired = await exportInternalRequestPdf('MAAT-1');
		const forbidden = await exportInternalRequestPdf('MAAT-1');

		expect(expired.ok).toBe(false);
		if (!expired.ok) {
			expect(expired.error.status).toBe(401);
			expect(expired.error.message).toMatch(/sessão expirou/i);
		}
		expect(forbidden.ok).toBe(false);
		if (!forbidden.ok) expect(forbidden.error.message).toMatch(/permissão/i);
	});

	it('distingue 401 público de 401 autenticado no fluxo do solicitante', async () => {
		pdfApi.getRequesterRequestPdf
			.mockRejectedValueOnce(new ApiError(401, 'unauthorized'))
			.mockRejectedValueOnce(new ApiError(401, 'unauthorized'));

		const publicResult = await exportRequesterRequestPdf('MAAT-1', identity);
		const authenticatedResult = await exportRequesterRequestPdf('MAAT-1');

		expect(publicResult.ok).toBe(false);
		if (!publicResult.ok) expect(publicResult.error.message).toMatch(/identidade/i);
		expect(authenticatedResult.ok).toBe(false);
		if (!authenticatedResult.ok) expect(authenticatedResult.error.message).toMatch(/sessão/i);
	});

	it('exibe mensagem específica para resposta PDF inválida', async () => {
		pdfApi.getInternalRequestPdf.mockRejectedValueOnce(new pdfApi.InvalidPdfResponseError());

		const result = await exportInternalRequestPdf('MAAT-1');

		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error.message).toMatch(/arquivo inválido/i);
	});

	it('exibe mensagem de conexão para erro inesperado', async () => {
		pdfApi.getRequesterRequestPdf.mockRejectedValueOnce(new TypeError('network down'));

		const result = await exportRequesterRequestPdf('MAAT-1');

		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error.message).toMatch(/conectar ao servidor/i);
	});
});
