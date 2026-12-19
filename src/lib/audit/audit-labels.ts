import type { AuditActor, AuditEntityType } from '$lib/types/audit';

// Espelho de exibição do `auditCatalog` do backend
// (backend/src/shared/audit/auditCatalog.ts). Toda entidade/ação nova no
// catálogo precisa entrar aqui para não cair no fallback de valor cru. O
// contrato de `/audit-history` só entrega o rótulo da ENTIDADE
// (`entity_type_label`); o rótulo da AÇÃO é responsabilidade da UI. A busca por
// texto do backend usa os valores crus (`action_type`, `entity_type`, ...), não
// estes rótulos. `audit-labels.test.ts` falha se uma ação do catálogo ficar sem rótulo.

export interface AuditEntityOption {
	value: AuditEntityType;
	label: string;
}

// Usado no filtro da tela (o rótulo de cada linha continua vindo do backend).
export const AUDIT_ENTITY_OPTIONS: readonly AuditEntityOption[] = [
	{ value: 'user', label: 'Usuários' },
	{ value: 'prioritization', label: 'Priorização' },
	{ value: 'request', label: 'Solicitações' },
	{ value: 'mapping', label: 'Mapeamento' },
	{ value: 'settings', label: 'Configuração do portal' },
	{ value: 'pending_item', label: 'Pendências' },
	{ value: 'report', label: 'Relatórios' },
	{ value: 'sla_pause', label: 'Pausas de SLA' },
	{ value: 'queue', label: 'Fila' },
	{ value: 'reports', label: 'Relatórios' },
	{ value: 'profile', label: 'Perfis' },
	{ value: 'conversation', label: 'Conversas' },
	{ value: 'conversation_message', label: 'Mensagens da Conversa' },
	{ value: 'sla_policy', label: 'Política de SLA' },
	{ value: 'sla_calendar', label: 'Calendário oficial' },
	{ value: 'sla_holiday', label: 'Feriados de SLA' },
	{ value: 'sla_alert_rule', label: 'Gatilhos de consumo' }
];

export function isAuditEntityType(value: string): value is AuditEntityType {
	return AUDIT_ENTITY_OPTIONS.some((option) => option.value === value);
}

const ENTITY_LABELS: Record<string, string> = Object.fromEntries(
	AUDIT_ENTITY_OPTIONS.map((option) => [option.value, option.label])
);

// Entidade fora do mapa exibe o valor cru — não quebra com vocabulário futuro.
export function getEntityLabel(entityType: string): string {
	return ENTITY_LABELS[entityType] ?? entityType;
}

// Ações compostas (`<entidade>.<ação>`) → frase curta de exibição.
const ACTION_LABELS: Record<string, string> = {
	'user.create': 'Usuário criado',
	'user.activate': 'Usuário ativado',
	'user.deactivate': 'Usuário desativado',
	'user.reset_password': 'Senha redefinida',
	'user.change_password': 'Senha alterada',
	'user.update_profile': 'Perfil de usuário atualizado',
	'user.update': 'Usuário atualizado',
	'prioritization.evaluate': 'Priorização avaliada',
	'request.assign': 'Solicitação atribuída',
	'request.reassign': 'Responsável alterado',
	'request.unassign': 'Atribuição removida',
	'request.status_change': 'Status alterado',
	'request.reopen': 'Solicitação reaberta',
	'request.update': 'Solicitação atualizada',
	'request.triage': 'Triagem registrada',
	// Motor de Status v4 (issue #124).
	'request.override_status_admin': 'Status definido por override (Administrador)',
	'request.access_denied': 'Acesso negado à mudança de status',
	// RF09 + RN13: acesso a Anexos.
	'request.view_attachment': 'Anexo visualizado',
	'request.download_attachment': 'Anexo baixado',
	'request.download_attachments': 'Anexos baixados (ZIP)',
	'mapping.assign': 'Mapeamento atribuído',
	'mapping.save': 'Mapeamento salvo',
	'mapping.complete': 'Mapeamento concluído',
	'settings.update': 'Configuração do portal atualizada',
	'pending_item.create': 'Pendência criada',
	'pending_item.respond': 'Pendência respondida',
	'pending_item.attach': 'Anexo adicionado à pendência',
	'pending_item.validate': 'Pendência validada',
	'pending_item.reopen': 'Pendência reaberta',
	'request.status_override': 'Status alterado com override',
	'prioritization.access_denied': 'Acesso negado à priorização',
	'queue.access_denied': 'Acesso negado à fila',
	'reports.access_denied': 'Acesso negado aos relatórios',
	'mapping.appointment_confirmed': 'Agendamento de mapeamento confirmado',
	'mapping.appointment_cancelled': 'Agendamento de mapeamento cancelado',
	'mapping.appointment_rescheduled': 'Agendamento de mapeamento reagendado',
	'conversation.lock': 'Conversa bloqueada',
	'conversation.unlock': 'Conversa liberada',
	'conversation_message.create': 'Mensagem da conversa criada',
	'conversation_message.edit': 'Mensagem da conversa editada',
	'conversation_message.delete': 'Mensagem da conversa excluída',
	'conversation_message.moderate': 'Mensagem da conversa moderada',
	'profile.create': 'Perfil criado',
	'profile.update': 'Perfil atualizado',
	'profile.activate': 'Perfil ativado',
	'profile.deactivate': 'Perfil desativado',
	'profile.duplicate': 'Perfil duplicado',
	'sla_policy.create': 'Política de SLA criada',
	'sla_policy.activate': 'Política de SLA ativada',
	'sla_calendar.update': 'Calendário oficial atualizado',
	'sla_holiday.create': 'Feriado de SLA criado',
	'sla_holiday.remove': 'Feriado de SLA removido',
	'sla_alert_rule.update': 'Gatilho de consumo atualizado',
	'sla_pause.pause': 'Pausa de SLA iniciada',
	'sla_pause.resume': 'Pausa de SLA retomada',
	'report.export_queue': 'Fila exportada (Excel)',
	'report.export_audit_logs': 'Histórico de logs exportado (Excel)'
};

export const AUDIT_ACTION_OPTIONS = Object.entries(ACTION_LABELS)
	.map(([value, label]) => ({ value, label }))
	.sort((left, right) => left.label.localeCompare(right.label, 'pt-BR'));

// Ação fora do mapa exibe o valor cru — não quebra com vocabulário futuro.
export function getActionLabel(actionType: string): string {
	return ACTION_LABELS[actionType] ?? actionType;
}

/** Nome exibido do ator de um evento (sistema e solicitante não têm usuário). */
export function getActorLabel(actor: AuditActor): string {
	if (actor.kind === 'system') return 'Sistema';
	return actor.displayName ?? (actor.kind === 'requester' ? 'Solicitante' : '—');
}
