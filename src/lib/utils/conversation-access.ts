import type { MappingHistoryEntry } from '$lib/types/internal-note';

export interface ConversationResponsibleInput {
	triageAssigneeId?: string | null;
	initialMappingAssigneeId?: string | null;
	mappings: readonly MappingHistoryEntry[];
}

/**
 * Espelha `responsavelFaseAtiva` do backend:
 * - sem nenhuma linha de Mapeamento, vale a designação inicial;
 * - com linhas, o Mapeamento aberto mais recente prevalece;
 * - sem Mapeamento aberto, o Responsável da triagem continua.
 */
export function resolveConversationResponsibleId(
	input: ConversationResponsibleInput
): string | null {
	if (input.mappings.length === 0) {
		return input.initialMappingAssigneeId ?? input.triageAssigneeId ?? null;
	}

	for (let index = input.mappings.length - 1; index >= 0; index -= 1) {
		const mapping = input.mappings[index]?.mapping;
		const isOpen = mapping?.targetStatus === null || mapping?.targetStatus === undefined;

		if (isOpen) return mapping?.mappingAssignee?.userId ?? input.triageAssigneeId ?? null;
	}

	return input.triageAssigneeId ?? null;
}
