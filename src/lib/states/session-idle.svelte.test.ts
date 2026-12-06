import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	goto: vi.fn(),
	touchSession: vi.fn(),
	logout: vi.fn(),
	clearDraft: vi.fn(),
	disconnect: vi.fn(),
	onSessionExpired: vi.fn(),
	trackUserActivity: vi.fn()
}));

vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('$app/navigation', () => ({ goto: mocks.goto }));
vi.mock('$app/paths', () => ({
	resolve: (route: string) => route.replace(/\([^)]+\)\//g, '')
}));
vi.mock('$lib/services/access.service', () => ({
	isAllowedReturnTo: (value: string) => value.startsWith('/') && !value.startsWith('//')
}));
vi.mock('$lib/services/auth.service', () => ({
	touchSession: mocks.touchSession,
	logout: mocks.logout
}));
vi.mock('$lib/services/solicitation-draft.service', () => ({ clearDraft: mocks.clearDraft }));
vi.mock('$lib/states/notification.svelte', () => ({
	notificationState: { disconnect: mocks.disconnect }
}));
vi.mock('$lib/utils/session-events', () => ({ onSessionExpired: mocks.onSessionExpired }));
vi.mock('$lib/utils/activity-tracker', () => ({ trackUserActivity: mocks.trackUserActivity }));

import {
	SESSION_IDLE_CHANNEL,
	computeDeadlineMs,
	isIdleExemptRoute,
	remainingSeconds,
	sessionIdleState,
	statusForRemaining
} from './session-idle.svelte';
import type { SessionInfo } from '$lib/types/auth';

const NOW = Date.parse('2026-01-01T12:00:00.000Z');

function makeSession(overrides: Partial<SessionInfo> = {}): SessionInfo {
	return {
		idleTimeoutSeconds: 1800,
		warningBeforeSeconds: 60,
		expiresAt: '2026-01-01T12:30:00.000Z',
		serverTime: '2026-01-01T12:00:00.000Z',
		...overrides
	};
}

class FakeBroadcastChannel {
	static instances: FakeBroadcastChannel[] = [];
	onmessage: ((event: MessageEvent) => void) | null = null;

	constructor(public readonly name: string) {
		FakeBroadcastChannel.instances.push(this);
	}

	postMessage(data: unknown): void {
		for (const channel of FakeBroadcastChannel.instances) {
			if (channel !== this && channel.name === this.name) {
				channel.onmessage?.({ data } as MessageEvent);
			}
		}
	}

	close(): void {
		FakeBroadcastChannel.instances = FakeBroadcastChannel.instances.filter(
			(channel) => channel !== this
		);
	}
}

describe('session-idle', () => {
	let expiredHandler: (() => void) | undefined;
	let activityHandler: (() => void) | undefined;

	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(NOW);
		FakeBroadcastChannel.instances = [];
		vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
		expiredHandler = undefined;
		activityHandler = undefined;
		mocks.onSessionExpired.mockImplementation((handler: () => void) => {
			expiredHandler = handler;
			return () => {
				expiredHandler = undefined;
			};
		});
		mocks.trackUserActivity.mockImplementation((handler: () => void) => {
			activityHandler = handler;
			return () => {
				activityHandler = undefined;
			};
		});
		mocks.touchSession.mockResolvedValue({ ok: true, data: makeSession() });
		mocks.goto.mockReset();
		mocks.touchSession.mockClear();
		mocks.logout.mockClear();
		mocks.clearDraft.mockClear();
		mocks.disconnect.mockClear();
	});

	afterEach(() => {
		sessionIdleState.stop();
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	describe('cálculo do prazo', () => {
		it('desconta o desvio entre serverTime e o relógio local', () => {
			const session = makeSession();
			const now = Date.parse('2026-01-01T12:00:30.000Z');
			const deadline = computeDeadlineMs(session, now);

			expect(deadline).toBe(Date.parse('2026-01-01T12:30:30.000Z'));
			expect(remainingSeconds(deadline, now)).toBe(1800);
		});

		it('usa o relógio local quando o payload é inválido', () => {
			expect(computeDeadlineMs(makeSession({ serverTime: 'não-data' }), NOW)).toBe(NOW);
		});

		it.each([
			[1801, 60, 'active'],
			[60, 60, 'warning'],
			[1, 60, 'warning'],
			[0, 60, 'expired']
		])('estado para %s segundos restantes é %s', (remaining, warning, expected) => {
			expect(statusForRemaining(remaining as number, warning as number)).toBe(expected);
		});

		it('isenta login e redefinição de senha', () => {
			expect(isIdleExemptRoute('/login')).toBe(true);
			expect(isIdleExemptRoute('/redefinir-senha')).toBe(true);
			expect(isIdleExemptRoute('/fila')).toBe(false);
		});
	});

	describe('ciclo de vida', () => {
		it('transiciona active → warning → expired e redireciona com reason', () => {
			sessionIdleState.start(makeSession(), 'user-1');

			expect(sessionIdleState.status).toBe('active');

			vi.advanceTimersByTime((1800 - 59) * 1000);
			expect(sessionIdleState.status).toBe('warning');

			vi.advanceTimersByTime(60_000);
			expect(sessionIdleState.status).toBe('expired');
			expect(mocks.clearDraft).toHaveBeenCalledWith('user-1');
			expect(mocks.disconnect).toHaveBeenCalledTimes(1);
			expect(mocks.goto).toHaveBeenCalledWith(expect.stringContaining('reason=idle'), {
				invalidateAll: true
			});
		});

		it('renova o prazo com touch e volta para active', async () => {
			sessionIdleState.start(makeSession(), 'user-1');
			vi.advanceTimersByTime((1800 - 30) * 1000);
			expect(sessionIdleState.status).toBe('warning');

			mocks.touchSession.mockResolvedValue({
				ok: true,
				data: makeSession({
					expiresAt: '2026-01-01T12:59:30.000Z',
					serverTime: '2026-01-01T12:29:30.000Z'
				})
			});

			await sessionIdleState.continueSession();

			expect(sessionIdleState.status).toBe('active');
			expect(sessionIdleState.remainingSeconds).toBe(1800);
		});

		it('chama touch quando o usuário faz uma ação', () => {
			sessionIdleState.start(makeSession(), 'user-1');
			activityHandler?.();

			expect(mocks.touchSession).toHaveBeenCalledTimes(1);
		});

		it('recalcula no visibilitychange sem esperar o timer', () => {
			sessionIdleState.start(makeSession(), 'user-1');

			vi.setSystemTime(NOW + (1800 - 10) * 1000);
			document.dispatchEvent(new Event('visibilitychange'));

			expect(sessionIdleState.status).toBe('warning');
		});

		it('expira quando o evento central de 401 session_expired dispara', () => {
			sessionIdleState.start(makeSession(), 'user-1');
			expiredHandler?.();

			expect(sessionIdleState.status).toBe('expired');
			expect(mocks.goto).toHaveBeenCalledTimes(1);
		});

		it('limpa rascunho e SSE ao sair agora', () => {
			sessionIdleState.start(makeSession(), 'user-1');
			sessionIdleState.logoutNow();

			expect(mocks.logout).toHaveBeenCalledTimes(1);
			expect(mocks.clearDraft).toHaveBeenCalledWith('user-1');
			expect(mocks.disconnect).toHaveBeenCalledTimes(1);
			expect(mocks.goto).toHaveBeenCalledWith('/login', { invalidateAll: true });
		});

		it('não deixa listeners ou timers órfãos ao parar', () => {
			sessionIdleState.start(makeSession(), 'user-1');
			sessionIdleState.stop();

			expect(expiredHandler).toBeUndefined();
			expect(activityHandler).toBeUndefined();
			expect(sessionIdleState.status).toBe('idle');
			vi.advanceTimersByTime(1800 * 1000);
			expect(mocks.goto).not.toHaveBeenCalled();
		});
	});

	describe('sincronização entre abas', () => {
		it('usá o canal rf23-session e propaga touch', async () => {
			sessionIdleState.start(makeSession(), 'user-1');

			expect(FakeBroadcastChannel.instances).toHaveLength(1);
			expect(FakeBroadcastChannel.instances[0].name).toBe(SESSION_IDLE_CHANNEL);

			mocks.touchSession.mockResolvedValue({
				ok: true,
				data: makeSession({
					expiresAt: '2026-01-01T13:30:00.000Z',
					serverTime: '2026-01-01T12:30:30.000Z'
				})
			});
			sessionIdleState.continueSession();
			await Promise.resolve();

			expect(FakeBroadcastChannel.instances[0]?.onmessage).not.toBeNull();
		});

		it('expira as demais abas ao receber expired', () => {
			sessionIdleState.start(makeSession(), 'user-1');
			const sender = new FakeBroadcastChannel(SESSION_IDLE_CHANNEL);

			sender.postMessage({ type: 'expired' });

			expect(sessionIdleState.status).toBe('expired');
			expect(mocks.goto).toHaveBeenCalledTimes(1);
		});

		it('atualiza o prazo ao receber touch de outra aba', () => {
			sessionIdleState.start(makeSession(), 'user-1');
			const sender = new FakeBroadcastChannel(SESSION_IDLE_CHANNEL);

			sender.postMessage({
				type: 'touch',
				expiresAt: '2026-01-01T13:30:00.000Z',
				serverTime: '2026-01-01T12:00:00.000Z'
			});

			expect(sessionIdleState.remainingSeconds).toBe(5400);
			expect(sessionIdleState.status).toBe('active');
		});

		it('leva as demais abas ao login ao receber logout', () => {
			sessionIdleState.start(makeSession(), 'user-1');
			const sender = new FakeBroadcastChannel(SESSION_IDLE_CHANNEL);

			sender.postMessage({ type: 'logout' });

			expect(sessionIdleState.status).toBe('idle');
			expect(mocks.goto).toHaveBeenCalledWith('/login', { invalidateAll: true });
		});
	});
});
