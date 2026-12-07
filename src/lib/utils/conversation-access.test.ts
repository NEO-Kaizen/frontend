import { describe, expect, it } from 'vitest';
import type { MappingHistoryEntry } from '$lib/types/internal-note';
import { resolveConversationResponsibleId } from './conversation-access';

function mapping(
	targetStatus: number | null,
	userId: string | null,
	overrides: Partial<MappingHistoryEntry['mapping']> = {}
): MappingHistoryEntry {
	return {
		mapping: {
			protocol: 'MAAT-8K3P-9X2M',
			id: `mapping-${userId ?? 'none'}-${targetStatus ?? 'open'}`,
			targetStatus,
			scheduledFor: null,
			durationMinutes: null,
			modality: null,
			meetingLink: null,
			location: null,
			participants: [],
			notes: null,
			mappingAssignee:
				userId === null
					? null
					: {
							id: `professional-${userId}`,
							userId,
							name: 'Bruno Analista',
							email: 'bruno.analista@email.com',
							jobTitle: null
						},
			...overrides
		},
		occurredAt: '2026-12-07T12:00:00.000Z'
	};
}

describe('resolveConversationResponsibleId', () => {
	it('usa a designação inicial quando ainda não há Mapeamento', () => {
		expect(
			resolveConversationResponsibleId({
				triageAssigneeId: 'triage',
				initialMappingAssigneeId: 'mapping',
				mappings: []
			})
		).toBe('mapping');
	});

	it('volta para a triagem quando todos os Mapeamentos foram concluídos', () => {
		expect(
			resolveConversationResponsibleId({
				triageAssigneeId: 'triage',
				initialMappingAssigneeId: 'mapping',
				mappings: [mapping(6, 'mapping')]
			})
		).toBe('triage');
	});

	it('usa o designado do Mapeamento aberto mais recente', () => {
		expect(
			resolveConversationResponsibleId({
				triageAssigneeId: 'triage',
				initialMappingAssigneeId: 'mapping',
				mappings: [mapping(6, 'old'), mapping(null, 'current')]
			})
		).toBe('current');
	});

	it('mantém a triagem quando o Mapeamento aberto não tem designado próprio', () => {
		expect(
			resolveConversationResponsibleId({
				triageAssigneeId: 'triage',
				initialMappingAssigneeId: 'mapping',
				mappings: [mapping(null, null)]
			})
		).toBe('triage');
	});
});
