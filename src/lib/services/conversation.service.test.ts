import { describe, expect, it, vi } from 'vitest';
import {
	applyMessage,
	canComposeMessage,
	composerDisabledReason,
	isMessageDeletable,
	isMessageEditable,
	isMessageModeratable,
	mergeMessages,
	validateMessageDraft,
	type ComposerPolicy,
	type MessagePermissions
} from './conversation.service';
import type { ConversationMessage } from '$lib/types/conversation';

vi.mock('$env/dynamic/public', () => ({
	env: { PUBLIC_API_URL: 'http://conversation.invalid' }
}));

const NOW = Date.parse('2026-12-06T12:00:00.000Z');

function message(overrides: Partial<ConversationMessage> = {}): ConversationMessage {
	return {
		id: '1',
		content: 'Olá',
		author: { id: '7', name: 'Ana', avatarUrl: null, kind: 'responsible' },
		createdAt: '2026-12-06T11:55:00.000Z',
		editedAt: null,
		deletedAt: null,
		deletedBy: null,
		attachments: [],
		references: [],
		...overrides
	};
}

function permissions(overrides: Partial<MessagePermissions> = {}): MessagePermissions {
	return {
		actorId: '7',
		isRequester: false,
		canReply: true,
		canWrite: true,
		canModerate: false,
		responseLocked: false,
		isTerminal: false,
		now: NOW,
		...overrides
	};
}

describe('conversation.service', () => {
	it('deduplica por id e ordena por id numérico', () => {
		const current = [message({ id: '2', content: 'antiga' }), message({ id: '10' })];
		const incoming = [message({ id: '2', content: 'atualizada' }), message({ id: '3' })];

		const merged = mergeMessages(current, incoming);

		expect(merged.map((item) => item.id)).toEqual(['2', '3', '10']);
		expect(merged[0]?.content).toBe('atualizada');
	});

	it('aplica uma mensagem no histórico sem duplicar', () => {
		const current = [message({ id: '1' })];
		const updated = message({ id: '1', content: 'editada', editedAt: '2026-12-06T12:00:00.000Z' });

		expect(applyMessage(current, updated)).toHaveLength(1);
		expect(applyMessage(current, updated)[0]?.content).toBe('editada');
	});

	it('rejeita rascunho vazio e aceita mensagem só de anexo', () => {
		const empty = validateMessageDraft({ content: '  ', references: [], attachments: [] });
		expect(empty.error).toBeTruthy();

		const onlyAttachment = validateMessageDraft({
			content: '',
			references: [],
			attachments: [new File(['x'], 'evidencia.pdf', { type: 'application/pdf' })]
		});
		expect(onlyAttachment.error).toBeNull();
	});

	it('limita o texto e as referências do rascunho', () => {
		const tooLong = validateMessageDraft({
			content: 'a'.repeat(2001),
			references: [],
			attachments: []
		});
		expect(tooLong.error).toContain('2000');

		const references = Array.from({ length: 21 }, (_, index) => ({
			type: 'field' as const,
			targetId: `field.${index}`
		}));
		const draft = validateMessageDraft({ content: 'oi', references, attachments: [] });

		expect(draft.error).toContain('20');
	});

	it('permite editar a própria mensagem dentro da janela e bloqueia o solicitante bloqueado', () => {
		expect(isMessageEditable(message(), permissions())).toBe(true);
		expect(isMessageEditable(message(), permissions({ actorId: '8', canModerate: true }))).toBe(
			false
		);
		expect(
			isMessageEditable(
				message(),
				permissions({ isRequester: true, responseLocked: true, canWrite: false })
			)
		).toBe(false);
		expect(
			isMessageEditable(message({ createdAt: '2026-12-06T11:00:00.000Z' }), permissions())
		).toBe(false);
		expect(
			isMessageEditable(
				message(),
				permissions({ isRequester: true, canReply: false, canWrite: false })
			)
		).toBe(false);
	});

	it('não edita nem exclui marcador de sistema, tombstone ou terminal', () => {
		const system = message({
			author: { id: '9', name: 'Sistema', avatarUrl: null, kind: 'system' }
		});
		expect(isMessageEditable(system, permissions())).toBe(false);
		expect(isMessageDeletable(system, permissions({ canModerate: true }))).toBe(false);

		const deleted = message({ deletedAt: '2026-12-06T12:00:00.000Z' });
		expect(isMessageDeletable(deleted, permissions({ canModerate: true }))).toBe(false);

		expect(isMessageEditable(message(), permissions({ isTerminal: true }))).toBe(false);
		expect(isMessageDeletable(message(), permissions({ isTerminal: true }))).toBe(false);
		expect(
			isMessageDeletable(message(), permissions({ isTerminal: true, canModerate: true }))
		).toBe(true);
	});

	it('modera apenas mensagens de outra pessoa', () => {
		expect(isMessageModeratable(message(), permissions({ canModerate: true, actorId: '8' }))).toBe(
			true
		);
		expect(isMessageModeratable(message(), permissions({ canModerate: true, actorId: '7' }))).toBe(
			false
		);
		expect(isMessageModeratable(message(), permissions({ canModerate: false, actorId: '8' }))).toBe(
			false
		);
	});

	it('explica o bloqueio, a espera pelo Responsável e o estado terminal', () => {
		const policy = composerPolicy({ isRequester: true, canReply: true });

		expect(composerDisabledReason(policy)).toContain('liberada pelo Responsável');
		expect(composerDisabledReason(composerPolicy({ readOnly: true, canReply: true }))).toContain(
			'liberada pelo Responsável'
		);
		expect(
			composerDisabledReason(
				composerPolicy({
					isRequester: true,
					state: { responseLocked: true, awaitingResponsible: true, isTerminal: false }
				})
			)
		).toContain('Aguardando designação');
		expect(
			composerDisabledReason(
				composerPolicy({
					isRequester: true,
					state: { responseLocked: false, awaitingResponsible: false, isTerminal: true }
				})
			)
		).toContain('encerrada');
	});

	it('habilita o compositor só quando a resposta está liberada e a conversa aceita escrita', () => {
		const unlocked = { responseLocked: false, awaitingResponsible: false, isTerminal: false };

		expect(canComposeMessage(composerPolicy({ canReply: true, state: unlocked }))).toBe(true);
		expect(canComposeMessage(composerPolicy({ canReply: true }))).toBe(false);
		expect(
			canComposeMessage(
				composerPolicy({ canReply: true, state: { ...unlocked, isTerminal: true } })
			)
		).toBe(false);
		expect(
			canComposeMessage(
				composerPolicy({ canReply: true, state: { ...unlocked, awaitingResponsible: true } })
			)
		).toBe(false);
		expect(canComposeMessage(composerPolicy({ canReply: true, state: unlocked, readOnly: true }))).toBe(
			false
		);
		expect(composerDisabledReason(composerPolicy({ canReply: true }))).toContain(
			'liberada pelo Responsável'
		);
		expect(
			composerDisabledReason(
				composerPolicy({ canReply: true, state: { ...unlocked, isTerminal: true } })
			)
		).toContain('somente para leitura');
	});

	it('desabilita o compositor e prioriza o erro de carregamento', () => {
		const policy = composerPolicy({ hasError: true });

		expect(canComposeMessage(policy)).toBe(false);
		expect(composerDisabledReason(policy)).toBe('Não foi possível carregar a Conversa.');
	});
});

function composerPolicy(overrides: Partial<ComposerPolicy> = {}): ComposerPolicy {
	return {
		state: { responseLocked: true, awaitingResponsible: false, isTerminal: false },
		isRequester: true,
		canReply: false,
		canWrite: false,
		readOnly: false,
		hasError: false,
		...overrides
	};
}
