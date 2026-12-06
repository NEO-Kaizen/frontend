// RF23 §8.3: apenas ação real do usuário renova a sessão. Timers, polling e
// SSE não disparam estes eventos, então nunca chegam ao `touch`.
export const ACTIVITY_TOUCH_THROTTLE_MS = 60_000;

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;

interface ActivityTrackerOptions {
	throttleMs?: number;
	now?: () => number;
	isVisible?: () => boolean;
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

	for (const eventName of ACTIVITY_EVENTS) {
		window.addEventListener(eventName, handleActivity, listenerOptions);
	}

	return () => {
		for (const eventName of ACTIVITY_EVENTS) {
			window.removeEventListener(eventName, handleActivity, listenerOptions);
		}
	};
}
