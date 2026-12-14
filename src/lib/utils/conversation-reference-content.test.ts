import { describe, expect, it } from 'vitest';
import type { ConversationReference } from '$lib/types/conversation';
import {
	insertReferenceToken,
	parseConversationContent,
	referencesInContent,
	stripUnavailableReferences,
	syncReferenceRequestsToContent,
	type ConversationContentSegment
} from './conversation-reference-content';

function reference(name: string, targetId = name): ConversationReference {
	return {
		type: 'field',
		targetId,
		name,
		value: null,
		available: true,
		downloadUrl: null
	};
}

function describeSegments(
	segments: readonly ConversationContentSegment<ConversationReference>[]
): string[] {
	return segments.map((segment) =>
		segment.kind === 'text' ? `text:${segment.text}` : `ref:${segment.reference.name}`
	);
}

describe('parseConversationContent', () => {
	it('segmenta o token no meio do texto', () => {
		const categoria = reference('Categoria');

		const parsed = parseConversationContent('Veja #Categoria agora', [categoria]);

		expect(describeSegments(parsed.segments)).toEqual([
			'text:Veja ',
			'ref:Categoria',
			'text: agora'
		]);
		expect(parsed.matchedReferences).toEqual([categoria]);
		expect(parsed.unmatchedReferences).toEqual([]);
	});

	it('reconhece token no início, no fim e só com o token', () => {
		const protocolo = reference('Protocolo');

		expect(describeSegments(parseConversationContent('#Protocolo', [protocolo]).segments)).toEqual([
			'ref:Protocolo'
		]);
		expect(
			describeSegments(parseConversationContent(`Detalhe #Protocolo`, [protocolo]).segments)
		).toEqual(['text:Detalhe ', 'ref:Protocolo']);
	});

	it('não consome a pontuação que vem depois do token', () => {
		const categoria = reference('Categoria');

		const parsed = parseConversationContent('Veja #Categoria.', [categoria]);

		expect(describeSegments(parsed.segments)).toEqual(['text:Veja ', 'ref:Categoria', 'text:.']);
	});

	it('aceita nome com ponto, como arquivo anexado ao pedido', () => {
		const arquivo = reference('fluxo_atual.pdf');

		const parsed = parseConversationContent('Confira #fluxo_atual.pdf por favor', [arquivo]);

		expect(parsed.matchedReferences).toEqual([arquivo]);
	});

	it('prefere o nome mais longo quando um é prefixo do outro', () => {
		const status = reference('Status');
		const statusDetalhado = reference('Status da solicitação');

		const parsed = parseConversationContent('Motivo: #Status da solicitação atual', [
			status,
			statusDetalhado
		]);

		expect(parsed.matchedReferences).toEqual([statusDetalhado]);
		expect(parsed.unmatchedReferences).toEqual([status]);
	});

	it('não casa quando o nome é prefixo de outra palavra', () => {
		const categoria = reference('Categoria');

		const parsed = parseConversationContent('Use #CategoriasArquivadas', [categoria]);

		expect(parsed.matchedReferences).toEqual([]);
		expect(describeSegments(parsed.segments)).toEqual(['text:Use #CategoriasArquivadas']);
	});

	it('documenta o mesmo token repetido e reporta a referência uma só vez', () => {
		const categoria = reference('Categoria');

		const parsed = parseConversationContent('#Categoria e de novo #Categoria', [categoria]);

		expect(describeSegments(parsed.segments)).toEqual([
			'ref:Categoria',
			'text: e de novo ',
			'ref:Categoria'
		]);
		expect(parsed.matchedReferences).toEqual([categoria]);
	});

	it('consome referências homônimas por ocorrência, na ordem', () => {
		const primeiro = reference('Anexo', 'att-1');
		const segundo = reference('Anexo', 'att-2');

		const parsed = parseConversationContent('#Anexo e #Anexo', [primeiro, segundo]);

		expect(parsed.segments).toEqual([
			{ kind: 'reference', text: '#Anexo', reference: primeiro },
			{ kind: 'text', text: ' e ' },
			{ kind: 'reference', text: '#Anexo', reference: segundo }
		]);
		expect(parsed.matchedReferences).toEqual([primeiro, segundo]);
		expect(parsed.unmatchedReferences).toEqual([]);
	});

	it('não casa token colado em palavra anterior', () => {
		const categoria = reference('Categoria');

		const parsed = parseConversationContent('valor#Categoria de novo', [categoria]);

		expect(parsed.matchedReferences).toEqual([]);
		expect(parsed.unmatchedReferences).toEqual([categoria]);
	});

	it('normaliza espaços nas bordas do nome ao casar', () => {
		const categoria = reference(' Categoria ');

		const parsed = parseConversationContent('Veja #Categoria', [categoria]);

		expect(parsed.matchedReferences).toEqual([categoria]);
	});

	it('mantém como texto o `#` sem Referência correspondente', () => {
		const parsed = parseConversationContent('Protocolo #123 e #Categoria', []);

		expect(describeSegments(parsed.segments)).toEqual(['text:Protocolo #123 e #Categoria']);
	});

	it('reporta sem token as referências legadas, na ordem original', () => {
		const protocolo = reference('Protocolo');
		const categoria = reference('Categoria');

		const parsed = parseConversationContent('Mensagem antiga', [protocolo, categoria]);

		expect(parsed.matchedReferences).toEqual([]);
		expect(parsed.unmatchedReferences).toEqual([protocolo, categoria]);
	});
});

describe('referencesInContent / stripUnavailableReferences', () => {
	it('filtra apenas as referências presentes no texto', () => {
		const protocolo = reference('Protocolo');
		const categoria = reference('Categoria');

		expect(referencesInContent('Veja #Categoria', [protocolo, categoria])).toEqual([categoria]);
	});

	it('remove do texto os tokens indisponíveis e mantém só as disponíveis presentes', () => {
		const protocolo = reference('Protocolo', 'request.protocol');
		const indisponivel: ConversationReference = { ...protocolo, available: false };
		const categoria = reference('Categoria', 'demand.category');

		expect(
			stripUnavailableReferences('Consulte #Protocolo e #Categoria', [indisponivel, categoria])
		).toEqual({
			content: 'Consulte  e #Categoria',
			references: [categoria]
		});
	});

	it('regressão: nome disponível mais longo não é mutilado pelo homônimo indisponível curto', () => {
		const disponivel = reference('fluxo.pdf.revisado', 'att-2');
		const indisponivel: ConversationReference = {
			...reference('fluxo.pdf', 'att-1'),
			available: false
		};

		expect(
			stripUnavailableReferences('Veja #fluxo.pdf.revisado e #fluxo.pdf fim', [
				disponivel,
				indisponivel
			])
		).toEqual({
			content: 'Veja #fluxo.pdf.revisado e  fim',
			references: [disponivel]
		});
	});
});

describe('syncReferenceRequestsToContent', () => {
	it('remove do draft a referência cujo token foi apagado do texto', () => {
		const catalog = [
			reference('Categoria', 'demand.category'),
			reference('Protocolo', 'request.protocol')
		];

		expect(
			syncReferenceRequestsToContent(
				'Veja #Categoria',
				[
					{ type: 'field', targetId: 'demand.category' },
					{ type: 'field', targetId: 'request.protocol' }
				],
				catalog
			)
		).toEqual([{ type: 'field', targetId: 'demand.category' }]);
	});

	it('preserva a referência sem item no catálogo', () => {
		expect(
			syncReferenceRequestsToContent(
				'Sem token aqui',
				[{ type: 'field', targetId: 'demand.unknown' }],
				[]
			)
		).toEqual([{ type: 'field', targetId: 'demand.unknown' }]);
	});
});

describe('insertReferenceToken', () => {
	it('substitui o `#consulta` pelo token no lugar onde o picker foi aberto', () => {
		const inserted = insertReferenceToken('Veja #cat agora', 5, 9, 'Categoria');

		expect(inserted.content).toBe('Veja #Categoria agora');
		expect(inserted.cursor).toBe('Veja #Categoria'.length);
	});

	it('separa o token do texto vizinho sem espaço', () => {
		expect(insertReferenceToken('Veja#cat', 4, 8, 'Categoria')).toEqual({
			content: 'Veja #Categoria',
			cursor: 'Veja #Categoria'.length
		});
		expect(insertReferenceToken('#cat!', 0, 4, 'Categoria').content).toBe('#Categoria!');
	});
});
