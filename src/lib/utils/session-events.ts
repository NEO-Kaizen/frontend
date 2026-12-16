export const SESSION_EXPIRED_EVENT = 'session:expired';

const target = new EventTarget();
let expired = false;

export function notifySessionExpired(): void {
	if (typeof window === 'undefined' || expired) return;

	expired = true;
	target.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
}

export function notifyIfSessionExpired(status: number, code?: string): void {
	if (status === 401 && code === 'session_expired') {
		notifySessionExpired();
	}
}

export function onSessionExpired(handler: () => void): () => void {
	const listener = () => handler();
	target.addEventListener(SESSION_EXPIRED_EVENT, listener);

	return () => target.removeEventListener(SESSION_EXPIRED_EVENT, listener);
}

export function isSessionExpired(): boolean {
	return expired;
}

export function resetSessionExpired(): void {
	expired = false;
}
