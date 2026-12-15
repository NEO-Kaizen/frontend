import {
	referenceKey,
	type ConversationReference,
	type ConversationReferenceRequest
} from '$lib/types/conversation';

// As Referências vivem no texto como tokens legíveis (`#Categoria`), inseridos
// pelo compositor na posição do cursor. O contrato continua estruturado
// (`content` + `references[]`): este util casa cada token do `content` com a
// Referência correspondente para renderizar o chip inline no lugar dela e para
// manter draft/edição sincronizados com o texto.

export type ConversationContentSegment<TReference> =
	{ kind: 'text'; text: string } | { kind: 'reference'; text: string; reference: TReference };

export interface ParsedConversationContent<TReference> {
	segments: ConversationContentSegment<TReference>[];
	/** Referências com ao menos um token no texto, na ordem da primeira ocorrência. */
	matchedReferences: TReference[];
	/** Referências sem token no texto (mensagens legadas), na ordem original. */
	unmatchedReferences: TReference[];
}

interface NamedReference {
	name: string;
}

const CONTINUATION_CHAR = /[\p{L}\p{N}_]/u;

// Um `#` só abre token em início de texto ou após espaço/pontuação de abertura;
// `abc#Nome`, fragmento de URL etc. continuam texto comum.
const TOKEN_PRECEDING_CHAR = /[\s([{'"<]/;

interface ReferenceCandidate<TReference> {
	reference: TReference;
	name: string;
}

function matchCandidateAt<TReference extends NamedReference>(
	content: string,
	index: number,
	candidates: readonly ReferenceCandidate<TReference>[],
	matched: ReadonlySet<TReference>
): ReferenceCandidate<TReference> | null {
	if (index > 0 && !TOKEN_PRECEDING_CHAR.test(content[index - 1])) return null;

	let fallback: ReferenceCandidate<TReference> | null = null;

	for (const candidate of candidates) {
		const { name } = candidate;

		if (content[index + 1] === undefined) continue;
		if (content.slice(index + 1, index + 1 + name.length).toLowerCase() !== name.toLowerCase()) {
			continue;
		}

		const nextChar = content[index + 1 + name.length];

		if (nextChar !== undefined && CONTINUATION_CHAR.test(nextChar)) continue;

		// Homônimos são consumidos por ocorrência (1º token → 1ª Referência de
		// mesmo nome); token repetido além disso volta ao primeiro nome casado.
		if (!matched.has(candidate.reference)) return candidate;
		fallback ??= candidate;
	}

	return fallback;
}

export function parseConversationContent<TReference extends NamedReference>(
	content: string,
	references: readonly TReference[]
): ParsedConversationContent<TReference> {
	// Maior nome primeiro: `#Status da solicitação` vence `#Status` no mesmo ponto.
	const candidates: ReferenceCandidate<TReference>[] = references
		.map((reference) => ({ reference, name: reference.name.trim() }))
		.filter((candidate) => candidate.name.length > 0)
		.sort((a, b) => b.name.length - a.name.length);

	const segments: ConversationContentSegment<TReference>[] = [];
	const matched = new Set<TReference>();
	const matchedReferences: TReference[] = [];
	let text = '';

	const flushText = (): void => {
		if (text) segments.push({ kind: 'text', text });
		text = '';
	};

	for (let index = 0; index < content.length; index++) {
		if (content[index] === '#') {
			const candidate = matchCandidateAt(content, index, candidates, matched);

			if (candidate) {
				flushText();
				segments.push({
					kind: 'reference',
					text: content.slice(index, index + 1 + candidate.name.length),
					reference: candidate.reference
				});
				if (!matched.has(candidate.reference)) {
					matched.add(candidate.reference);
					matchedReferences.push(candidate.reference);
				}
				index += candidate.name.length;
				continue;
			}
		}

		text += content[index];
	}

	flushText();

	return {
		segments,
		matchedReferences,
		unmatchedReferences: references.filter((reference) => !matched.has(reference))
	};
}

/** Referências (identidade do array recebido) que têm token presente no texto. */
export function referencesInContent<TReference extends NamedReference>(
	content: string,
	references: readonly TReference[]
): TReference[] {
	return parseConversationContent(content, references).matchedReferences;
}

export interface PreparedEditedReferences {
	content: string;
	references: ConversationReference[];
}

/**
 * Prepara a edição a partir de UM parse da lista completa de Referências:
 * remove do texto os tokens das indisponíveis e mantém no payload apenas as
 * disponíveis com token presente. Parsear subconjuntos separados casaria o
 * nome mais curto dentro do token de um nome mais longo disponível.
 */
export function stripUnavailableReferences(
	content: string,
	references: readonly ConversationReference[]
): PreparedEditedReferences {
	const parsed = parseConversationContent(content, references);

	return {
		content: parsed.segments
			.map((segment) =>
				segment.kind === 'reference' && !segment.reference.available ? '' : segment.text
			)
			.join(''),
		references: parsed.matchedReferences.filter((reference) => reference.available)
	};
}

/**
 * Mantém no draft apenas as Referências selecionadas cujo token continua no
 * texto. Referência sem item no catálogo é preservada: sem o nome não há como
 * saber se o token sumiu.
 */
export function syncReferenceRequestsToContent(
	content: string,
	requests: readonly ConversationReferenceRequest[],
	catalog: readonly ConversationReference[]
): ConversationReferenceRequest[] {
	const matchedKeys = new Set(referencesInContent(content, catalog).map(referenceKey));
	const catalogKeys = new Set(catalog.map(referenceKey));

	return requests.filter(
		(request) => !catalogKeys.has(referenceKey(request)) || matchedKeys.has(referenceKey(request))
	);
}

export interface InsertedReferenceToken {
	content: string;
	cursor: number;
}

/** Substitui o trecho `#consulta` sob o cursor pelo token `#Nome` da Referência escolhida. */
export function insertReferenceToken(
	content: string,
	start: number,
	end: number,
	name: string
): InsertedReferenceToken {
	const token = `#${name.trim()}`;
	const before = content.slice(0, start);
	const after = content.slice(end);
	const prefix = before && !/\s/.test(before.at(-1) ?? '') ? ' ' : '';
	const suffix = after && !/[\s.,;:!?)\]}]/.test(after.at(0) ?? '') ? ' ' : '';
	const inserted = `${prefix}${token}${suffix}`;

	return {
		content: `${before}${inserted}${after}`,
		cursor: before.length + inserted.length
	};
}
