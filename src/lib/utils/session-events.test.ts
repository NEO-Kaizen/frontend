import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
	isSessionExpired,
	notifyIfSessionExpired,
	notifySessionExpired,
	onSessionExpired,
	resetSessionExpired
} from './session-events';

describe('session-events', () => {
	beforeEach(() => {
		resetSessionExpired();
	});

	it('emite um único evento até o reset', () => {
		const handler = vi.fn();
		const unsubscribe = onSessionExpired(handler);

		notifySessionExpired();
		notifySessionExpired();

		expect(handler).toHaveBeenCalledTimes(1);
		expect(isSessionExpired()).toBe(true);

		resetSessionExpired();
		notifySessionExpired();

		expect(handler).toHaveBeenCalledTimes(2);
		unsubscribe();
	});

	it('remove o listener ao cancelar a inscrição', () => {
		const handler = vi.fn();
		const unsubscribe = onSessionExpired(handler);

		unsubscribe();
		notifySessionExpired();

		expect(handler).not.toHaveBeenCalled();
	});

	it('só sinaliza expiração para 401 com código session_expired', () => {
		const handler = vi.fn();
		const unsubscribe = onSessionExpired(handler);

		notifyIfSessionExpired(401, 'unauthenticated');
		expect(handler).not.toHaveBeenCalled();

		notifyIfSessionExpired(403, 'session_expired');
		expect(handler).not.toHaveBeenCalled();

		notifyIfSessionExpired(401, 'session_expired');
		expect(handler).toHaveBeenCalledTimes(1);
		expect(isSessionExpired()).toBe(true);

		unsubscribe();
	});
});
