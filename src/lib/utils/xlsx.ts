// Gerador mínimo de planilha XLSX (uma aba, sem estilos), sem dependências.
// Um .xlsx é um ZIP com alguns XMLs do Office Open XML; aqui o ZIP é gravado
// sem compressão (método "store"), que todo leitor de planilhas aceita.

export type SpreadsheetCell = string | number | null;

const XLSX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const MAX_SHEET_NAME_LENGTH = 31;

export function buildXlsx(rows: SpreadsheetCell[][], sheetName = 'Planilha'): Blob {
	const files: Array<[string, string]> = [
		['[Content_Types].xml', CONTENT_TYPES_XML],
		['_rels/.rels', ROOT_RELS_XML],
		['xl/workbook.xml', workbookXml(sheetName)],
		['xl/_rels/workbook.xml.rels', WORKBOOK_RELS_XML],
		['xl/worksheets/sheet1.xml', sheetXml(rows)]
	];
	const encoder = new TextEncoder();
	const zip = createStoredZip(files.map(([name, xml]) => ({ name, data: encoder.encode(xml) })));

	return new Blob([zip], { type: XLSX_MIME_TYPE });
}

// ---- XML ----

const XML_HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

const CONTENT_TYPES_XML = `${XML_HEADER}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`;

const ROOT_RELS_XML = `${XML_HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;

const WORKBOOK_RELS_XML = `${XML_HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`;

function workbookXml(sheetName: string): string {
	// O Excel limita o nome da aba a 31 caracteres e recusa : \ / ? * [ ].
	const safeName = sheetName.replace(/[:\\/?*[\]]/g, ' ').slice(0, MAX_SHEET_NAME_LENGTH);
	return `${XML_HEADER}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${escapeXml(safeName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`;
}

function sheetXml(rows: SpreadsheetCell[][]): string {
	const rowsXml = rows
		.map((cells, rowIndex) => {
			const rowNumber = rowIndex + 1;
			const cellsXml = cells
				.map((cell, columnIndex) => cellXml(cell, `${columnName(columnIndex)}${rowNumber}`))
				.join('');
			return `<row r="${rowNumber}">${cellsXml}</row>`;
		})
		.join('');

	return `${XML_HEADER}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowsXml}</sheetData></worksheet>`;
}

// Texto vai como "inline string": nunca é interpretado como fórmula.
function cellXml(cell: SpreadsheetCell, reference: string): string {
	if (cell === null || cell === '') return '';
	if (typeof cell === 'number') {
		return Number.isFinite(cell) ? `<c r="${reference}"><v>${cell}</v></c>` : '';
	}
	return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(cell)}</t></is></c>`;
}

// 0 → A, 25 → Z, 26 → AA.
export function columnName(index: number): string {
	let name = '';
	let current = index + 1;
	while (current > 0) {
		const remainder = (current - 1) % 26;
		name = String.fromCharCode(65 + remainder) + name;
		current = Math.floor((current - 1) / 26);
	}
	return name;
}

function escapeXml(value: string): string {
	return (
		value
			// Caracteres de controle são inválidos em XML 1.0 (exceto tab e quebras).
			// eslint-disable-next-line no-control-regex
			.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
	);
}

// ---- ZIP (método store) ----

interface ZipEntry {
	name: string;
	data: Uint8Array;
}

// Data fixa (01/01/2024 00:00) no formato DOS: o arquivo não depende da hora.
const DOS_TIME = 0;
const DOS_DATE = ((2024 - 1980) << 9) | (1 << 5) | 1;
// Bit 11: nomes em UTF-8.
const UTF8_FLAG = 0x0800;

function createStoredZip(entries: ZipEntry[]): Uint8Array<ArrayBuffer> {
	const encoder = new TextEncoder();
	const localParts: Uint8Array[] = [];
	const centralParts: Uint8Array[] = [];
	let offset = 0;

	for (const entry of entries) {
		const name = encoder.encode(entry.name);
		const crc = crc32(entry.data);
		const size = entry.data.length;

		const local = new DataView(new ArrayBuffer(30));
		local.setUint32(0, 0x04034b50, true);
		local.setUint16(4, 20, true);
		local.setUint16(6, UTF8_FLAG, true);
		local.setUint16(8, 0, true);
		local.setUint16(10, DOS_TIME, true);
		local.setUint16(12, DOS_DATE, true);
		local.setUint32(14, crc, true);
		local.setUint32(18, size, true);
		local.setUint32(22, size, true);
		local.setUint16(26, name.length, true);
		local.setUint16(28, 0, true);
		localParts.push(new Uint8Array(local.buffer), name, entry.data);

		const central = new DataView(new ArrayBuffer(46));
		central.setUint32(0, 0x02014b50, true);
		central.setUint16(4, 20, true);
		central.setUint16(6, 20, true);
		central.setUint16(8, UTF8_FLAG, true);
		central.setUint16(10, 0, true);
		central.setUint16(12, DOS_TIME, true);
		central.setUint16(14, DOS_DATE, true);
		central.setUint32(16, crc, true);
		central.setUint32(20, size, true);
		central.setUint32(24, size, true);
		central.setUint16(28, name.length, true);
		central.setUint16(30, 0, true);
		central.setUint16(32, 0, true);
		central.setUint16(34, 0, true);
		central.setUint16(36, 0, true);
		central.setUint32(38, 0, true);
		central.setUint32(42, offset, true);
		centralParts.push(new Uint8Array(central.buffer), name);

		offset += 30 + name.length + size;
	}

	const centralSize = centralParts.reduce((total, part) => total + part.length, 0);
	const end = new DataView(new ArrayBuffer(22));
	end.setUint32(0, 0x06054b50, true);
	end.setUint16(8, entries.length, true);
	end.setUint16(10, entries.length, true);
	end.setUint32(12, centralSize, true);
	end.setUint32(16, offset, true);

	return concatBytes([...localParts, ...centralParts, new Uint8Array(end.buffer)]);
}

function concatBytes(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
	const result = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
	let position = 0;
	for (const part of parts) {
		result.set(part, position);
		position += part.length;
	}
	return result;
}

const CRC32_TABLE = (() => {
	const table = new Uint32Array(256);
	for (let index = 0; index < 256; index++) {
		let value = index;
		for (let bit = 0; bit < 8; bit++) {
			value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
		}
		table[index] = value >>> 0;
	}
	return table;
})();

export function crc32(data: Uint8Array): number {
	let crc = 0xffffffff;
	for (const byte of data) {
		crc = CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
	}
	return (crc ^ 0xffffffff) >>> 0;
}
