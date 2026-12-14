import { describe, expect, it } from 'vitest';
import type { MappingHistoryEntry } from '$lib/types/internal-note';
import { resolveConversationResponsibleId } from './conversation-access.service';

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
			appointmentStatus: null,
			confirmedAt: null,
			cancelledAt: null,
			cancellationReason: null,
			rescheduledFromId: null,
			rescheduledAt: null,
			rescheduleReason: null,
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

	it('ignora Mapeamentos anteriores à última reabertura', () => {
		const beforeReopen = mapping(null, 'old');
		beforeReopen.occurredAt = '2026-12-01T12:00:00.000Z';

		expect(
			resolveConversationResponsibleId({
				triageAssigneeId: 'triage',
				initialMappingAssigneeId: 'mapping',
				mappings: [beforeReopen],
				lastReopenedAt: '2026-12-05T12:00:00.000Z'
			})
		).toBe('mapping');
	});

	it('não infere Mapeamento quando o histórico não está disponível', () => {
		expect(
			resolveConversationResponsibleId({
				triageAssigneeId: 'triage',
				initialMappingAssigneeId: 'mapping',
				mappings: [],
				mappingsAvailable: false
			})
		).toBe('triage');
	});

	it('usa o Mapeamento criado depois da reabertura', () => {
		const beforeReopen = mapping(6, 'old');
		beforeReopen.occurredAt = '2026-12-01T12:00:00.000Z';
		const afterReopen = mapping(null, 'current');
		afterReopen.occurredAt = '2026-12-06T12:00:00.000Z';

		expect(
			resolveConversationResponsibleId({
				triageAssigneeId: 'triage',
				initialMappingAssigneeId: 'mapping',
				mappings: [beforeReopen, afterReopen],
				lastReopenedAt: '2026-12-05T12:00:00.000Z'
			})
		).toBe('current');
	});
});
