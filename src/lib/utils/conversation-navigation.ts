import { tick } from 'svelte';
import type { ConversationReference } from '$lib/types/conversation';

export const CONVERSATION_OPEN_SECTION_EVENT = 'conversation:open-section';

export interface ConversationOpenSectionDetail {
	id: string;
}

export function requestOpenConversationSection(id: string): void {
	if (typeof window === 'undefined') return;

	window.dispatchEvent(
		new CustomEvent<ConversationOpenSectionDetail>(CONVERSATION_OPEN_SECTION_EVENT, {
			detail: { id }
		})
	);
}

export function highlightConversationTarget(element: HTMLElement | null): void {
	if (!element) return;

	element.scrollIntoView({ behavior: 'smooth', block: 'center' });
	element.classList.add('conversation-highlight');
	window.setTimeout(() => element.classList.remove('conversation-highlight'), 2000);
}

export function conversationSectionForReference(
	reference: ConversationReference,
	mode: 'public' | 'authenticated' | null
): string | null {
	if (reference.targetId === 'request.protocol' || reference.targetId === 'request.status') {
		return 'tracking-header';
	}
	if (reference.targetId === 'request.meeting') return 'tracking-meeting';
	if (reference.targetId.startsWith('requester.')) return 'tracking-requester';
	if (reference.targetId.startsWith('demand.')) return 'tracking-demand';
	if (reference.targetId.startsWith('operational.')) {
		return mode === 'authenticated' ? 'tracking-operational' : 'tracking-impacts';
	}
	if (reference.targetId.startsWith('complementary.')) return 'tracking-complementary';
	if (reference.targetId.startsWith('request.')) return 'tracking-metadata';

	return null;
}

export function adminConversationSectionForReference(
	reference: ConversationReference
): string | null {
	if (reference.targetId === 'request.meeting') return 'mapping-schedule';
	if (reference.targetId.startsWith('request.')) return 'internal-request-summary';
	if (reference.targetId.startsWith('requester.')) return 'section-requester';
	if (reference.targetId.startsWith('demand.')) return 'section-demand';
	if (reference.targetId.startsWith('operational.')) return 'section-operational';
	if (reference.targetId.startsWith('complementary.')) return 'section-complementary';

	return null;
}

export async function focusConversationSection(sectionId: string | null): Promise<boolean> {
	if (!sectionId) return false;

	requestOpenConversationSection(sectionId);
	await tick();

	const element = await waitForElement(`#${CSS.escape(sectionId)}`);

	if (!element) return false;

	// O evento acima só alcança listeners já montados. Quando a aba acabou de
	// ser trocada, o ToggleSection pode montar depois; abrir pelo trigger
	// garante a seção expandida sem depender de um atraso arbitrário.
	const trigger = element.querySelector<HTMLButtonElement>('.toggle-trigger');

	if (trigger?.getAttribute('aria-expanded') !== 'true') trigger?.click();

	await tick();
	highlightConversationTarget(element);

	return true;
}

function waitForElement(selector: string, timeoutMs = 5000): Promise<HTMLElement | null> {
	const existing = document.querySelector<HTMLElement>(selector);
	if (existing) return Promise.resolve(existing);

	return new Promise((resolve) => {
		const observer = new MutationObserver(() => {
			const element = document.querySelector<HTMLElement>(selector);
			if (!element) return;
			observer.disconnect();
			window.clearTimeout(timer);
			resolve(element);
		});
		const timer = window.setTimeout(() => {
			observer.disconnect();
			resolve(null);
		}, timeoutMs);

		observer.observe(document.body, { childList: true, subtree: true });
	});
}

export async function focusPendencyItem(targetId: string): Promise<boolean> {
	const itemSelector = `[data-pendency-item-id="${CSS.escape(targetId)}"]`;
	const existing = document.querySelector<HTMLElement>(itemSelector);

	if (existing) {
		highlightConversationTarget(existing);
		return true;
	}

	const card = document.querySelector<HTMLElement>(
		`[data-pendency-item-ids~="${CSS.escape(targetId)}"]`
	);
	const toggle = card?.querySelector<HTMLButtonElement>('.card-toggle');

	if (toggle?.getAttribute('aria-expanded') !== 'true') toggle?.click();

	const item = await waitForElement(itemSelector);

	if (!item) return false;

	highlightConversationTarget(item);
	return true;
}
