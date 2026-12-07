import { describe, expect, it } from 'vitest';
import type { ConversationReference } from '$lib/types/conversation';
import {
	adminConversationSectionForReference,
	conversationSectionForReference
} from './conversation-navigation';

function reference(type: ConversationReference['type'], targetId: string): ConversationReference {
	return {
		type,
		targetId,
		name: 'Alvo',
		value: null,
		available: true,
		downloadUrl: null
	};
}

describe('conversation-navigation', () => {
	it('mapeia os alvos do acompanhamento público para as seções', () => {
		expect(conversationSectionForReference(reference('field', 'request.protocol'), 'public')).toBe(
			'tracking-header'
		);
		expect(conversationSectionForReference(reference('field', 'request.meeting'), 'public')).toBe(
			'tracking-meeting'
		);
		expect(conversationSectionForReference(reference('field', 'requester.area'), 'public')).toBe(
			'tracking-requester'
		);
		expect(
			conversationSectionForReference(reference('field', 'operational.volumetry'), 'public')
		).toBe('tracking-impacts');
		expect(
			conversationSectionForReference(reference('field', 'operational.volumetry'), 'authenticated')
		).toBe('tracking-operational');
		expect(
			conversationSectionForReference(reference('field', 'complementary.additionalNotes'), 'public')
		).toBe('tracking-complementary');
		expect(
			conversationSectionForReference(reference('field', 'unknown.field'), 'public')
		).toBeNull();
	});

	it('mapeia os alvos do detalhe interno para as seções do detalhe', () => {
		expect(adminConversationSectionForReference(reference('field', 'request.protocol'))).toBe(
			'internal-request-summary'
		);
		expect(adminConversationSectionForReference(reference('field', 'request.meeting'))).toBe(
			'mapping-schedule'
		);
		expect(adminConversationSectionForReference(reference('field', 'requester.area'))).toBe(
			'section-requester'
		);
		expect(adminConversationSectionForReference(reference('field', 'demand.category'))).toBe(
			'section-demand'
		);
		expect(adminConversationSectionForReference(reference('field', 'operational.volumetry'))).toBe(
			'section-operational'
		);
		expect(
			adminConversationSectionForReference(reference('field', 'complementary.additionalNotes'))
		).toBe('section-complementary');
		expect(adminConversationSectionForReference(reference('field', 'unknown.field'))).toBeNull();
	});
});
