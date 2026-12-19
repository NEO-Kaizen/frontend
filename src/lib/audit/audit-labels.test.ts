import { describe, expect, it } from 'vitest';
import { AUDIT_ACTION_OPTIONS, getActionLabel } from './audit-labels';

// Todas as ações do `auditCatalog` do backend
// (backend/src/shared/audit/auditCatalog.ts, 57 ações). Ao criar uma ação nova
// no backend, inclua-a aqui e em `ACTION_LABELS`.
const BACKEND_AUDIT_ACTIONS = [
	'user.create',
	'user.activate',
	'user.deactivate',
	'user.reset_password',
	'user.change_password',
	'user.update_profile',
	'user.update',
	'prioritization.evaluate',
	'prioritization.access_denied',
	'request.assign',
	'request.reassign',
	'request.unassign',
	'request.status_change',
	'request.reopen',
	'request.update',
	'request.triage',
	'request.override_status_admin',
	'request.status_override',
	'request.access_denied',
	'request.view_attachment',
	'request.download_attachment',
	'request.download_attachments',
	'sla_pause.pause',
	'sla_pause.resume',
	'queue.access_denied',
	'reports.access_denied',
	'report.export_queue',
	'report.export_audit_logs',
	'mapping.assign',
	'mapping.save',
	'mapping.complete',
	'mapping.appointment_confirmed',
	'mapping.appointment_cancelled',
	'mapping.appointment_rescheduled',
	'settings.update',
	'pending_item.create',
	'pending_item.respond',
	'pending_item.attach',
	'pending_item.validate',
	'pending_item.reopen',
	'profile.create',
	'profile.update',
	'profile.activate',
	'profile.deactivate',
	'profile.duplicate',
	'conversation.unlock',
	'conversation.lock',
	'conversation_message.create',
	'conversation_message.edit',
	'conversation_message.delete',
	'conversation_message.moderate',
	'sla_policy.create',
	'sla_policy.activate',
	'sla_calendar.update',
	'sla_holiday.create',
	'sla_holiday.remove',
	'sla_alert_rule.update'
] as const;

describe('audit-labels — ações', () => {
	it('cobre as 57 ações do catálogo do backend', () => {
		expect(BACKEND_AUDIT_ACTIONS).toHaveLength(57);
		expect(new Set(BACKEND_AUDIT_ACTIONS).size).toBe(57);
	});

	it.each(BACKEND_AUDIT_ACTIONS)('%s tem rótulo explícito', (action) => {
		const label = getActionLabel(action);

		expect(label.trim()).not.toBe('');
		expect(label).not.toBe(action);
	});

	it('não repete rótulos (evita opções ambíguas no dropdown)', () => {
		const labels = BACKEND_AUDIT_ACTIONS.map((action) => getActionLabel(action));

		expect(new Set(labels).size).toBe(labels.length);
	});

	it('AUDIT_ACTION_OPTIONS inclui as ações de Conversa e está ordenado por rótulo', () => {
		const values = AUDIT_ACTION_OPTIONS.map((option) => option.value);

		expect(values).toEqual(
			expect.arrayContaining(['conversation_message.create', 'conversation.lock'])
		);
		expect(AUDIT_ACTION_OPTIONS.find((o) => o.value === 'conversation_message.create')?.label).toBe(
			'Mensagem da conversa criada'
		);

		const labels = AUDIT_ACTION_OPTIONS.map((option) => option.label);
		expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b, 'pt-BR')));
	});

	it('mantém o fallback para ação desconhecida', () => {
		expect(getActionLabel('acao.inexistente')).toBe('acao.inexistente');
	});
});
