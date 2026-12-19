import { describe, expect, it } from 'vitest';
import { parseCsv } from './csv';

describe('parseCsv', () => {
	it('lê campos entre aspas separados por ponto e vírgula, com CRLF e BOM', () => {
		const text = '﻿"Tipo";"Concluídas"\r\n"Etapa";"3"\r\n';

		expect(parseCsv(text)).toEqual([
			['Tipo', 'Concluídas'],
			['Etapa', '3']
		]);
	});

	it('mantém aspas duplicadas, separador e quebra de linha dentro de aspas', () => {
		const text = '"Diz ""oi""";"a;b";"linha 1\nlinha 2"';

		expect(parseCsv(text)).toEqual([['Diz "oi"', 'a;b', 'linha 1\nlinha 2']]);
	});

	it('aceita campos sem aspas, campos vazios e linha final sem quebra', () => {
		expect(parseCsv('a;;c\nd;e;')).toEqual([
			['a', '', 'c'],
			['d', 'e', '']
		]);
	});

	it('usa o separador informado', () => {
		expect(parseCsv('a,b', ',')).toEqual([['a', 'b']]);
	});

	it('texto vazio não gera linhas', () => {
		expect(parseCsv('')).toEqual([]);
		expect(parseCsv('﻿')).toEqual([]);
	});
});
