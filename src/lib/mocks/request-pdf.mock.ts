import type { FileDownload } from '$lib/types/attachment';

export type RequestPdfMockMode = 'internal' | 'authenticated' | 'public';

interface RequestPdfMockInput {
	protocol: string;
	mode: RequestPdfMockMode;
}

const MODE_LINES: Record<RequestPdfMockMode, string[]> = {
	internal: [
		'DOCUMENTO INTERNO',
		'Inclui os dados internos e a identificacao dos anexos.',
		'Nao inclui historico de logs nem resumo de pendencias.',
		'Conteudo de exemplo gerado pelo mock do frontend.'
	],
	authenticated: [
		'SOLICITACAO - RECORTE DO SOLICITANTE',
		'Sem historico de logs internos.',
		'Conteudo de exemplo gerado pelo mock do frontend.'
	],
	public: [
		'SOLICITACAO - RECORTE PUBLICO',
		'Sem dados operacionais e sem anexos.',
		'Conteudo de exemplo gerado pelo mock do frontend.'
	]
};

const FONT_SIZE = 11;
const FIRST_LINE_Y = 780;
const LINE_HEIGHT = 22;
const LEFT_MARGIN = 48;

function escapePdfText(value: string): string {
	return value.replace(/([\\()])/g, '\\$1');
}

function delay(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildPdf(lines: string[]): Blob {
	const encoder = new TextEncoder();
	const header = '%PDF-1.4\n';

	const content = lines
		.map(
			(line, index) =>
				`BT /F1 ${FONT_SIZE} Tf ${LEFT_MARGIN} ${
					FIRST_LINE_Y - index * LINE_HEIGHT
				} Td (${escapePdfText(line)}) Tj ET`
		)
		.join('\n');

	const stream = `${content}\n`;

	const objects = [
		'1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
		'2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
		'3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
		'4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
		`5 0 obj\n<< /Length ${encoder.encode(stream).length} >>\nstream\n${stream}endstream\nendobj\n`
	];

	const offsets: number[] = [];
	let body = header;

	for (const object of objects) {
		offsets.push(encoder.encode(body).length);
		body += object;
	}

	const xrefStart = encoder.encode(body).length;

	const xref = [
		'xref',
		`0 ${objects.length + 1}`,
		'0000000000 65535 f ',
		...offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n `)
	].join('\n');

	const pdf = `${body}${xref}\ntrailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

	return new Blob([pdf], { type: 'application/pdf' });
}

export async function requestPdfMock({
	protocol,
	mode
}: RequestPdfMockInput): Promise<FileDownload> {
	await delay(900);

	return {
		blob: buildPdf([
			`Protocolo: ${protocol}`,
			...MODE_LINES[mode],
			`Gerado em: ${new Date().toLocaleString('pt-BR')}`
		]),
		filename: `relatorio-solicitacao-${protocol}.pdf`
	};
}
