import type { ExportFieldDefinition, ExportResource } from '$lib/types/export';
import type { SessionUser } from '$lib/types/auth';
import { has, isRootActor } from '$lib/utils/permission-checks';

// Espelho do whitelist do backend (backend/src/shared/export/exportPolicy.ts).
// A ordem é a ordem padrão das colunas no arquivo gerado.
export const QUEUE_EXPORT_FIELDS: readonly ExportFieldDefinition[] = [
	{ key: 'protocol', label: 'Protocolo' },
	{ key: 'createdAt', label: 'Data de Abertura' },
	{ key: 'area', label: 'Área' },
	{ key: 'processName', label: 'Processo' },
	{ key: 'category', label: 'Categoria' },
	{ key: 'status', label: 'Status' },
	{ key: 'priority', label: 'Prioridade' },
	{ key: 'assignee', label: 'Responsável' },
	{ key: 'mappingScheduledFor', label: 'Data de Mapeamento' },
	{ key: 'updatedAt', label: 'Data da Última Atualização' },
	{ key: 'triageResult', label: 'Resultado da Triagem' },
	{ key: 'completedAt', label: 'Data de Conclusão' }
];

export const AUDIT_LOG_EXPORT_FIELDS: readonly ExportFieldDefinition[] = [
	{ key: 'audit_id', label: 'ID' },
	{ key: 'occurred_at', label: 'Data/Hora' },
	{ key: 'entity_type', label: 'Entidade' },
	{ key: 'action_type', label: 'Ação' },
	{ key: 'actor_name', label: 'Usuário (ator)' },
	{ key: 'entity_id', label: 'ID da Entidade' },
	{ key: 'previous_value', label: 'Valor Anterior', sensitive: true },
	{ key: 'new_value', label: 'Valor Novo', sensitive: true },
	{ key: 'note', label: 'Nota/Justificativa', sensitive: true },
	{ key: 'last_technical_message', label: 'Mensagem Técnica', sensitive: true },
	{ key: 'ip_address', label: 'IP', sensitive: true },
	{ key: 'change_origin', label: 'Origem' }
];

const FIELDS_BY_RESOURCE: Record<ExportResource, readonly ExportFieldDefinition[]> = {
	queue: QUEUE_EXPORT_FIELDS,
	audit_logs: AUDIT_LOG_EXPORT_FIELDS
};

/**
 * Campos sensíveis são exclusivos de perfis administrativos (Administrador ou
 * Root). Na sessão atual isso corresponde a `user:manage` ou `isRoot`.
 */
export function canViewSensitiveExportFields(user: SessionUser | null | undefined): boolean {
	return isRootActor(user) || has('user:manage', user);
}

export function getExportFields(resource: ExportResource): readonly ExportFieldDefinition[] {
	return FIELDS_BY_RESOURCE[resource];
}

/**
 * Campos que o perfil pode exportar. Campos sensíveis são exclusivos de
 * perfis administrativos — a mesma regra aplicada no backend (`resolveFields`).
 */
export function getVisibleExportFields(
	resource: ExportResource,
	canViewSensitiveFields: boolean
): readonly ExportFieldDefinition[] {
	return getExportFields(resource).filter((field) => !field.sensitive || canViewSensitiveFields);
}

export function isExportFieldVisible(
	field: ExportFieldDefinition,
	canViewSensitiveFields: boolean
): boolean {
	return !field.sensitive || canViewSensitiveFields;
}
