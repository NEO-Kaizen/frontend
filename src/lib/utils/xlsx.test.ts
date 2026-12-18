import { describe, expect, it } from 'vitest';
import { readBlobAsText } from './download';
import { buildXlsx, columnName, crc32 } from './xlsx';

function readBlobBytes(blob: Blob): Promise<Uint8Array> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
		reader.onerror = () => reject(reader.error);
		reader.readAsArrayBuffer(blob);
	});
}

describe('columnName', () => {
	it('converte o índice da coluna em letras', () => {
		expect([0, 1, 25, 26, 27, 51, 52, 701, 702].map(columnName)).toEqual([
			'A',
			'B',
			'Z',
			'AA',
			'AB',
			'AZ',
			'BA',
			'ZZ',
			'AAA'
		]);
	});
});

describe('crc32', () => {
	it('confere com o valor de referência do algoritmo', () => {
		expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
	});
});

describe('buildXlsx', () => {
	it('gera um ZIP com as partes de uma planilha', async () => {
		const blob = buildXlsx([['Etapa', 'Concluídas']], 'Relatório');
		const bytes = await readBlobBytes(blob);
		const view = new DataView(bytes.buffer);
		const content = await readBlobAsText(blob);

		expect(blob.type).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
		// Assinatura do primeiro arquivo e do fim do diretório central do ZIP.
		expect(view.getUint32(0, true)).toBe(0x04034b50);
		expect(view.getUint32(bytes.length - 22, true)).toBe(0x06054b50);
		expect(view.getUint16(bytes.length - 22 + 10, true)).toBe(5);
		for (const part of [
			'[Content_Types].xml',
			'_rels/.rels',
			'xl/workbook.xml',
			'xl/_rels/workbook.xml.rels',
			'xl/worksheets/sheet1.xml'
		]) {
			expect(content).toContain(part);
		}
		expect(content).toContain('<sheet name="Relatório" sheetId="1" r:id="rId1"/>');
	});

	it('grava números como valores, texto como string e pula células vazias', async () => {
		const content = await readBlobAsText(
			buildXlsx([
				['Nome', 'Horas'],
				['Triagem', 12.5],
				['Vazia', null]
			])
		);

		expect(content).toContain('<row r="1"><c r="A1" t="inlineStr">');
		expect(content).toContain('<c r="B2"><v>12.5</v></c>');
		expect(content).toContain(
			'<row r="3"><c r="A3" t="inlineStr"><is><t xml:space="preserve">Vazia</t></is></c></row>'
		);
	});

	it('escapa caracteres especiais de XML e limpa o nome da aba', async () => {
		const content = await readBlobAsText(buildXlsx([['<a & "b">\u0001']], 'Aba: [1]/2'));

		// O caractere de controle sai do texto da célula (o ZIP em si tem bytes binários).
		expect(content).toContain('<t xml:space="preserve">&lt;a &amp; &quot;b&quot;&gt;</t>');
		expect(content).toContain('<sheet name="Aba   1  2"');
	});
});
