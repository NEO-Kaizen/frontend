import { MOCK_DOMAINS } from '$lib/mocks';
import type { FileDownload } from '$lib/types/attachment';
import type { RequesterIdentity } from '$lib/types/requester-tracking';
import { readDownloadFilename } from '$lib/utils/download';
import { apiFetch, requesterIdentityHeaders } from './client';

const PDF_CONTENT_TYPE = 'application/pdf';
const PDF_SIGNATURE = '%PDF-';

export class InvalidPdfResponseError extends Error {
	constructor() {
		super('O servidor não retornou um arquivo PDF válido.');
		this.name = 'InvalidPdfResponseError';
	}
}

const REQUESTER_PDF_PATH = (protocol: string) =>
	`/reports/request/protocol/${encodeURIComponent(protocol)}/pdf`;

const INTERNAL_PDF_PATH = (protocol: string) =>
	`/reports/request/internal/${encodeURIComponent(protocol)}/pdf`;

const fallbackFilename = (protocol: string) => `relatorio-solicitacao-${protocol}.pdf`;

async function validatePdfBlob(blob: Blob): Promise<void> {
	const blobContentType = blob.type.split(';')[0]?.trim().toLowerCase();

	if (blobContentType !== PDF_CONTENT_TYPE) {
		throw new InvalidPdfResponseError();
	}

	const signature = await blob.slice(0, 5).text();

	if (signature !== PDF_SIGNATURE) {
		throw new InvalidPdfResponseError();
	}
}

async function readPdfResponse(response: Response, protocol: string): Promise<FileDownload> {
	const contentType = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();

	if (contentType !== PDF_CONTENT_TYPE) {
		throw new InvalidPdfResponseError();
	}

	const blob = await response.blob();

	await validatePdfBlob(blob);

	return {
		blob,
		filename: readDownloadFilename(response, fallbackFilename(protocol))
	};
}

export async function getRequesterRequestPdf(
	protocol: string,
	identity: RequesterIdentity | null = null
): Promise<FileDownload> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.reports) {
		const { requestPdfMock } = await import('$lib/mocks/request-pdf.mock');

		return requestPdfMock({
			protocol,
			mode: identity ? 'public' : 'authenticated'
		});
	}

	const response = await apiFetch(REQUESTER_PDF_PATH(protocol), {
		headers: requesterIdentityHeaders(identity)
	});

	return readPdfResponse(response, protocol);
}

export async function getInternalRequestPdf(protocol: string): Promise<FileDownload> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.reports) {
		const { requestPdfMock } = await import('$lib/mocks/request-pdf.mock');

		return requestPdfMock({
			protocol,
			mode: 'internal'
		});
	}

	const response = await apiFetch(INTERNAL_PDF_PATH(protocol));

	return readPdfResponse(response, protocol);
}
