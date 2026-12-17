// RF23 §8.3: apenas ação real do usuário renova a sessão. Timers, polling e
// SSE não disparam estes eventos, então nunca chegam ao `touch`.
export const ACTIVITY_TOUCH_THROTTLE_MS = 60_000;

export const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;

interface ActivityTrackerOptions {
	throttleMs?: number;
	now?: () => number;
	isVisible?: () => boolean;
}

// Um timeout curto configurado no backend não pode ficar sem renovação por
// causa de um throttle fixo de 60s: nunca ultrapassamos metade do timeout.
export function resolveActivityThrottleMs(idleTimeoutSeconds: number): number {
	const halfTimeoutMs = Math.floor((idleTimeoutSeconds * 1000) / 2);
	return Math.min(ACTIVITY_TOUCH_THROTTLE_MS, Math.max(1000, halfTimeoutMs));
}

export function trackUserActivity(
	onActivity: () => void,
	{
		throttleMs = ACTIVITY_TOUCH_THROTTLE_MS,
		now = Date.now,
		isVisible = () => !document.hidden
	}: ActivityTrackerOptions = {}
): () => void {
	if (typeof window === 'undefined') return () => {};

	let lastActivityAt = Number.NEGATIVE_INFINITY;

	function handleActivity(): void {
		if (!isVisible()) return;

		const current = now();
		if (current - lastActivityAt < throttleMs) return;

		lastActivityAt = current;
		onActivity();
	}

	const listenerOptions: AddEventListenerOptions = { passive: true };
	// `scroll` não borbulha: sem capture, rolagem em painéis/tabelas internas
	// nunca chegaria ao listener de window.
	const scrollOptions: AddEventListenerOptions = { passive: true, capture: true };
	const optionsFor = (eventName: (typeof ACTIVITY_EVENTS)[number]): AddEventListenerOptions =>
		eventName === 'scroll' ? scrollOptions : listenerOptions;

	for (const eventName of ACTIVITY_EVENTS) {
		window.addEventListener(eventName, handleActivity, optionsFor(eventName));
	}

	return () => {
		for (const eventName of ACTIVITY_EVENTS) {
			window.removeEventListener(eventName, handleActivity, optionsFor(eventName));
		}
	};
}
