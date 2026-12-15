import { SLA_FEDERATION_UNITS, SLA_IBGE_UF_PREFIXES } from '$lib/types/sla-policy';

/**
 * Tabela pública de municípios do IBGE, usada pelo seletor de feriado
 * municipal da Política de SLA (contrato backend#344): a UI envia o código
 * IBGE de 7 dígitos em `scopeValue` e o backend valida formato e prefixo
 * de UF. Os dados são externos — validados item a item antes do uso.
 */
export const IBGE_MUNICIPALITIES_URL =
	'https://servicodados.ibge.gov.br/api/v1/localidades/municipios';

export interface IbgeMunicipality {
	code: string;
	name: string;
	uf: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function parseMunicipality(value: unknown): IbgeMunicipality | null {
	if (!isRecord(value)) return null;
	const { id, nome, microrregiao } = value;
	if (!isRecord(microrregiao) || !isRecord(microrregiao.mesorregiao)) return null;
	const uf = microrregiao.mesorregiao.UF;
	if (!isRecord(uf)) return null;
	const { sigla } = uf;
	const code = typeof id === 'number' && Number.isInteger(id) ? String(id) : null;
	if (
		!code ||
		!/^\d{7}$/.test(code) ||
		!SLA_IBGE_UF_PREFIXES.has(code.slice(0, 2)) ||
		typeof nome !== 'string' ||
		nome.trim() === '' ||
		typeof sigla !== 'string' ||
		!Object.hasOwn(SLA_FEDERATION_UNITS, sigla)
	) {
		return null;
	}
	return { code, name: nome, uf: sigla };
}

export async function fetchIbgeMunicipalities(
	fetchImpl: typeof fetch = fetch
): Promise<IbgeMunicipality[]> {
	const response = await fetchImpl(IBGE_MUNICIPALITIES_URL);
	if (!response.ok) {
		throw new Error(`IBGE respondeu ${response.status} ao listar municípios.`);
	}
	const raw: unknown = await response.json();
	if (!Array.isArray(raw)) {
		throw new Error('Resposta inesperada da tabela de municípios do IBGE.');
	}
	const seenCodes = new Set<string>();
	const municipalities = raw
		.map(parseMunicipality)
		.filter((municipality): municipality is IbgeMunicipality => municipality !== null)
		.filter((municipality) => {
			if (seenCodes.has(municipality.code)) return false;
			seenCodes.add(municipality.code);
			return true;
		});
	if (municipalities.length === 0) {
		throw new Error('A tabela de municípios do IBGE veio vazia.');
	}
	return municipalities.sort(
		(a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.uf.localeCompare(b.uf)
	);
}
