import type { MappingHistoryEntry } from '$lib/types/internal-note';

export interface ConversationResponsibleInput {
	triageAssigneeId?: string | null;
	initialMappingAssigneeId?: string | null;
	mappings: readonly MappingHistoryEntry[];
	/** `false` quando o histórico de Mapeamentos não está disponível. */
	mappingsAvailable?: boolean;
	/** `requests.last_reopened_at`: Mapeamentos anteriores não autorizam. */
	lastReopenedAt?: string | null;
}

/**
 * Espelha `responsavelFaseAtiva`/`CURRENT_MAPPING_ASSIGNEE_JOIN` do backend:
 * - Mapeamentos anteriores à última reabertura são históricos;
 * - sem nenhuma linha vigente, vale a designação inicial;
 * - com linhas vigentes, o Mapeamento aberto mais recente prevalece;
 * - sem Mapeamento aberto, o Responsável da triagem continua.
 */
export function resolveConversationResponsibleId(
	input: ConversationResponsibleInput
): string | null {
	// Sem o histórico de Mapeamentos não há como distinguir “sem Mapeamento”
	// de “Mapeamento aberto”. Nesse caso, só a triagem é inferível com
	// segurança; leitores `all` continuam cobertos pela chave.
	if (input.mappingsAvailable === false) {
		return input.triageAssigneeId ?? null;
	}

	const lastReopenedAt = input.lastReopenedAt;
	const mappings = lastReopenedAt
		? input.mappings.filter((entry) => entry.occurredAt >= lastReopenedAt)
		: input.mappings;

	if (mappings.length === 0) {
		return input.initialMappingAssigneeId ?? input.triageAssigneeId ?? null;
	}

	for (let index = mappings.length - 1; index >= 0; index -= 1) {
		const mapping = mappings[index]?.mapping;
		const isOpen = mapping?.targetStatus === null || mapping?.targetStatus === undefined;

		if (isOpen) return mapping?.mappingAssignee?.userId ?? input.triageAssigneeId ?? null;
	}

	return input.triageAssigneeId ?? null;
}
