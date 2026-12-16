import { describe, expect, it, vi } from 'vitest';
import { fetchIbgeMunicipalities, IBGE_MUNICIPALITIES_URL } from './ibge.api';

function ibgeResponse(body: unknown, ok = true, status = 200): Response {
	return {
		ok,
		status,
		json: () => Promise.resolve(body)
	} as Response;
}

const MUNICIPALITY_SP = {
	id: 3550308,
	nome: 'São Paulo',
	microrregiao: { mesorregiao: { UF: { sigla: 'SP', nome: 'São Paulo' } } }
};
const MUNICIPALITY_CAMPINAS = {
	id: 3509502,
	nome: 'Campinas',
	microrregiao: { mesorregiao: { UF: { sigla: 'SP', nome: 'São Paulo' } } }
};

describe('fetchIbgeMunicipalities', () => {
	it('mapeia código, nome e UF e ordena por nome', async () => {
		const fetchImpl = vi
			.fn<typeof fetch>()
			.mockResolvedValue(ibgeResponse([MUNICIPALITY_SP, MUNICIPALITY_CAMPINAS]));
		await expect(fetchIbgeMunicipalities(fetchImpl)).resolves.toEqual([
			{ code: '3509502', name: 'Campinas', uf: 'SP' },
			{ code: '3550308', name: 'São Paulo', uf: 'SP' }
		]);
		expect(fetchImpl).toHaveBeenCalledWith(IBGE_MUNICIPALITIES_URL);
	});

	it('ignora itens malformados da tabela externa', async () => {
		const fetchImpl = vi
			.fn<typeof fetch>()
			.mockResolvedValue(
				ibgeResponse([
					MUNICIPALITY_SP,
					MUNICIPALITY_SP,
					{ id: '3550308' },
					null,
					{ nome: 'Sem UF' },
					{ ...MUNICIPALITY_SP, id: 123 },
					{ ...MUNICIPALITY_SP, id: 9999999 }
				])
			);
		await expect(fetchIbgeMunicipalities(fetchImpl)).resolves.toEqual([
			{ code: '3550308', name: 'São Paulo', uf: 'SP' }
		]);
	});

	it('rejeita quando o IBGE responde erro ou formato inesperado', async () => {
		await expect(
			fetchIbgeMunicipalities(vi.fn<typeof fetch>().mockResolvedValue(ibgeResponse({}, false, 503)))
		).rejects.toThrow('503');
		await expect(
			fetchIbgeMunicipalities(vi.fn<typeof fetch>().mockResolvedValue(ibgeResponse({ data: [] })))
		).rejects.toThrow('inesperada');
		await expect(
			fetchIbgeMunicipalities(vi.fn<typeof fetch>().mockResolvedValue(ibgeResponse([])))
		).rejects.toThrow('vazia');
	});
});
