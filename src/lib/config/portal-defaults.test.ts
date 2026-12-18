import { describe, expect, it } from 'vitest';
import { DEFAULT_STATUSES } from './portal-defaults';

describe('catálogo default de status', () => {
	it('mantém 1–17 e restaura o 19 sem recriar o 18', () => {
		expect(DEFAULT_STATUSES.map((status) => status.id)).toEqual([
			1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 19
		]);
	});

	it('não altera nomes nem o conjunto de status vitais de 1–17', () => {
		expect(DEFAULT_STATUSES.slice(0, 17).map(({ id, name }) => ({ id, name }))).toEqual([
			{ id: 1, name: 'Solicitação enviada' },
			{ id: 2, name: 'Aguardando triagem' },
			{ id: 3, name: 'Em triagem' },
			{ id: 4, name: 'Pendente de informações' },
			{ id: 5, name: 'Aguardando mapeamento' },
			{ id: 6, name: 'Mapeamento agendado' },
			{ id: 7, name: 'Em mapeamento' },
			{ id: 8, name: 'Em análise de viabilidade' },
			{ id: 9, name: 'Elegível' },
			{ id: 10, name: 'Não elegível' },
			{ id: 11, name: 'Priorizado' },
			{ id: 12, name: 'Backlog' },
			{ id: 13, name: 'Direcionado para outra área' },
			{ id: 14, name: 'Em desenvolvimento' },
			{ id: 15, name: 'Em homologação' },
			{ id: 16, name: 'Concluído' },
			{ id: 17, name: 'Cancelado' }
		]);
		expect(DEFAULT_STATUSES.filter((status) => status.isCore).map((status) => status.id)).toEqual([
			1, 3, 4, 6, 7, 16, 17
		]);
	});

	it('restaura Duplicada (19) com as flags de saída de Triagem', () => {
		expect(DEFAULT_STATUSES.find((status) => status.id === 19)).toEqual({
			id: 19,
			name: 'Duplicada',
			isCore: false,
			isPublic: false,
			isTerminal: true,
			isPaused: false,
			isDuplicateCorpusEligible: false,
			triageMode: 'conclusion_only',
			mappingMode: 'none',
			isRestricted: false,
			tone: 'neutral',
			isActive: true
		});
	});
});
