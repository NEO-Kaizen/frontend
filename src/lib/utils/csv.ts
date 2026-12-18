// Leitura de CSV (RFC 4180) com separador configurável. Aceita campos entre
// aspas, aspas duplicadas (`""`), quebras de linha dentro de aspas, CRLF ou LF
// e o BOM UTF-8 que o backend coloca no início dos relatórios.
export function parseCsv(text: string, delimiter = ';'): string[][] {
	const source = text.startsWith('﻿') ? text.slice(1) : text;
	const rows: string[][] = [];
	let row: string[] = [];
	let field = '';
	let inQuotes = false;

	for (let index = 0; index < source.length; index++) {
		const char = source[index];

		if (inQuotes) {
			if (char === '"' && source[index + 1] === '"') {
				field += '"';
				index++;
			} else if (char === '"') {
				inQuotes = false;
			} else {
				field += char;
			}
			continue;
		}

		if (char === '"') {
			inQuotes = true;
		} else if (char === delimiter) {
			row.push(field);
			field = '';
		} else if (char === '\n' || char === '\r') {
			if (char === '\r' && source[index + 1] === '\n') index++;
			row.push(field);
			rows.push(row);
			row = [];
			field = '';
		} else {
			field += char;
		}
	}

	// Última linha sem quebra no final.
	if (field !== '' || row.length > 0) {
		row.push(field);
		rows.push(row);
	}

	return rows;
}
