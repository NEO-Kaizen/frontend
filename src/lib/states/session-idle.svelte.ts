import { SvelteURLSearchParams } from 'svelte/reactivity';
import { browser } from '$app/environment';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { isAllowedReturnTo } from '$lib/services/access.service';
import { logout, touchSession } from '$lib/services/auth.service';
import { clearDraft } from '$lib/services/solicitation-draft.service';
import { notificationState } from '$lib/states/notification.svelte';
import type { SessionInfo } from '$lib/types/auth';
import { trackUserActivity } from '$lib/utils/activity-tracker';
import { onSessionExpired } from '$lib/utils/session-events';

export type SessionIdleStatus = 'idle' | 'active' | 'warning' | 'expired';

export const SESSION_IDLE_CHANNEL = 'rf23-session';
export const SESSION_IDLE_STORAGE_KEY = 'maat:session-idle:message';

interface SessionMessage {
	type: 'touch' | 'expired' | 'logout';
	expiresAt?: string;
	serverTime?: string;
	sentAt?: number;
}

// `serverTime` corrige o desvio do relógio do cliente: o prazo é calculado no
// instante da leitura usando a diferença informada pelo servidor.
export function computeDeadlineMs(session: SessionInfo, nowMs: number): number {
	const serverTimeMs = Date.parse(session.serverTime);
	const expiresAtMs = Date.parse(session.expiresAt);

	if (Number.isNaN(serverTimeMs) || Number.isNaN(expiresAtMs)) return nowMs;

	return expiresAtMs - (serverTimeMs - nowMs);
}

export function remainingSeconds(deadlineMs: number, nowMs: number): number {
	return Math.max(0, Math.ceil((deadlineMs - nowMs) / 1000));
}

export function statusForRemaining(
	remaining: number,
	warningBeforeSeconds: number
): SessionIdleStatus {
	if (remaining <= 0) return 'expired';
	if (remaining <= warningBeforeSeconds) return 'warning';
	return 'active';
}

export function isIdleExemptRoute(route: string): boolean {
	const pathname = route.split('?')[0] ?? route;
	const loginPath = resolve('/(public)/login');
	const changePasswordPath = resolve('/(app)/redefinir-senha');

	return (
		pathname === loginPath ||
		pathname.startsWith(`${loginPath}/`) ||
		pathname === changePasswordPath ||
		pathname.startsWith(`${changePasswordPath}/`)
	);
}

class SessionIdleState {
	status = $state<SessionIdleStatus>('idle');
	remainingSeconds = $state(0);
	warningBeforeSeconds = $state(0);

	private currentSession: SessionInfo | null = null;
	private userId: string | null = null;
	private deadlineMs: number | null = null;
	private tickTimer: ReturnType<typeof setInterval> | null = null;
	private stopTracking: (() => void) | null = null;
	private unsubscribeExpired: (() => void) | null = null;
	private channel: BroadcastChannel | null = null;
	private storageListener: ((event: StorageEvent) => void) | null = null;

	start(session: SessionInfo, userId: string): void {
		if (!browser) return;

		if (this.status !== 'idle' && this.userId === userId) {
			this.applySession(session);
			return;
		}

		this.teardown();
		this.userId = userId;
		this.applySession(session);
		if (this.status === 'expired') return;

		this.stopTracking = trackUserActivity(() => {
			void this.touch();
		});
		this.tickTimer = setInterval(() => this.refresh(), 1000);
		this.unsubscribeExpired = onSessionExpired(() => this.expire());
		window.addEventListener('focus', this.handleVisibilityChange);
		document.addEventListener('visibilitychange', this.handleVisibilityChange);
		this.openChannel();
	}

	stop(): void {
		this.teardown();
		this.status = 'idle';
		this.remainingSeconds = 0;
		this.deadlineMs = null;
		this.currentSession = null;
		this.userId = null;
	}

	// visibilitychange/focus recalculam: timers de abas em segundo plano são
	// estrangulados pelo navegador e não podem ser a fonte do restante.
	refresh(): void {
		if (this.deadlineMs === null || this.status === 'expired') return;

		const remaining = remainingSeconds(this.deadlineMs, Date.now());
		this.remainingSeconds = remaining;

		const next = statusForRemaining(remaining, this.warningBeforeSeconds);
		if (next === 'expired') {
			this.expire();
			return;
		}

		this.status = next;
	}

	async touch(): Promise<void> {
		if (this.deadlineMs === null || this.status === 'expired') return;

		const result = await touchSession();

		if (!result.ok) {
			if (result.error.status === 401 && result.error.code === 'session_expired') {
				this.expire();
			}
			return;
		}

		this.applySession(result.data);
		this.status = 'active';
		this.broadcast({
			type: 'touch',
			expiresAt: result.data.expiresAt,
			serverTime: result.data.serverTime
		});
	}

	continueSession(): Promise<void> {
		return this.touch();
	}

	expire(fromBroadcast = false): void {
		if (this.status === 'expired') return;

		this.status = 'expired';
		if (!fromBroadcast) this.broadcast({ type: 'expired' });
		this.cleanupLocalData();
		this.teardown();
		void this.redirectToLogin();
	}

	logoutNow(fromBroadcast = false): void {
		if (!fromBroadcast) this.broadcast({ type: 'logout' });
		this.cleanupLocalData();
		this.stop();
		void logout();
		void goto(resolve('/(public)/login'), { invalidateAll: true });
	}

	private applySession(session: SessionInfo, nowMs = Date.now()): void {
		this.currentSession = session;
		this.warningBeforeSeconds = session.warningBeforeSeconds;
		this.deadlineMs = computeDeadlineMs(session, nowMs);
		this.refresh();
	}

	private cleanupLocalData(): void {
		clearDraft(this.userId);
		notificationState.disconnect();
	}

	private handleVisibilityChange = (): void => {
		this.refresh();
	};

	private redirectToLogin(): void {
		if (!browser) return;

		const current = `${window.location.pathname}${window.location.search}`;
		const params = new SvelteURLSearchParams({ reason: 'idle' });

		if (isAllowedReturnTo(current) && !isIdleExemptRoute(current)) {
			params.set('returnTo', current);
		}

		// O caminho base já passou por resolve(); acrescentamos apenas a query.
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		void goto(`${resolve('/(public)/login')}?${params.toString()}`, { invalidateAll: true });
	}

	private openChannel(): void {
		if (typeof BroadcastChannel !== 'undefined') {
			this.channel = new BroadcastChannel(SESSION_IDLE_CHANNEL);
			this.channel.onmessage = (event: MessageEvent<SessionMessage>) => {
				this.handleMessage(event.data);
			};
			return;
		}

		this.storageListener = (event: StorageEvent) => {
			if (event.key !== SESSION_IDLE_STORAGE_KEY || !event.newValue) return;
			try {
				this.handleMessage(JSON.parse(event.newValue) as SessionMessage);
			} catch {
				// Payload externo inválido é ignorado.
			}
		};
		window.addEventListener('storage', this.storageListener);
	}

	private closeChannel(): void {
		this.channel?.close();
		this.channel = null;

		if (this.storageListener && browser) {
			window.removeEventListener('storage', this.storageListener);
			this.storageListener = null;
		}
	}

	private broadcast(message: SessionMessage): void {
		if (this.channel) {
			this.channel.postMessage(message);
			return;
		}

		if (browser) {
			localStorage.setItem(
				SESSION_IDLE_STORAGE_KEY,
				JSON.stringify({ ...message, sentAt: Date.now() })
			);
		}
	}

	private handleMessage(message: unknown): void {
		if (!message || typeof message !== 'object') return;

		const data = message as SessionMessage;

		if (data.type === 'expired') {
			this.expire(true);
			return;
		}

		if (data.type === 'logout') {
			if (this.status !== 'idle') this.logoutNow(true);
			return;
		}

		if (data.type === 'touch' && this.currentSession && data.expiresAt && data.serverTime) {
			if (this.status === 'idle' || this.status === 'expired') return;
			this.applySession({
				...this.currentSession,
				expiresAt: data.expiresAt,
				serverTime: data.serverTime
			});
		}
	}

	private teardown(): void {
		this.stopTracking?.();
		this.stopTracking = null;

		if (this.tickTimer !== null) {
			clearInterval(this.tickTimer);
			this.tickTimer = null;
		}

		this.unsubscribeExpired?.();
		this.unsubscribeExpired = null;

		if (browser) {
			window.removeEventListener('focus', this.handleVisibilityChange);
			document.removeEventListener('visibilitychange', this.handleVisibilityChange);
		}

		this.closeChannel();
	}
}

export const sessionIdleState = new SessionIdleState();
