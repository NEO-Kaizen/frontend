import { SvelteURLSearchParams } from 'svelte/reactivity';
import { browser } from '$app/environment';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { isAllowedReturnTo, isIgnoredReturnToRoute } from '$lib/services/access.service';
import { logout, touchSession } from '$lib/services/auth.service';
import { sanitizeSessionInfo } from '$lib/services/session.service';
import { clearDraft } from '$lib/services/solicitation-draft.service';
import { notificationState } from '$lib/states/notification.svelte';
import type { SessionInfo } from '$lib/types/auth';
import { resolveActivityThrottleMs, trackUserActivity } from '$lib/utils/activity-tracker';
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

// `serverTime` corrige o desvio entre o relógio do cliente e o do servidor no
// instante da leitura; o prazo fica fixo daí em diante e `refresh()` o consome.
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
	const rawPathname = route.split('?')[0] ?? route;
	const pathname = rawPathname.length > 1 ? rawPathname.replace(/\/+$/, '') : rawPathname;

	// Reutiliza as rotas que o próprio access.service já trata como ignoradas
	// em returnTo (/login e /sem-autorizacao). A normalização preserva a
	// isenção de rotas com barra final (ex.: /login/).
	if (isIgnoredReturnToRoute(pathname) || isIgnoredReturnToRoute(rawPathname)) return true;

	const changePasswordPath = resolve('/(app)/redefinir-senha');

	return pathname === changePasswordPath || pathname.startsWith(`${changePasswordPath}/`);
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

		this.startTracking(resolveActivityThrottleMs(session.idleTimeoutSeconds));
		this.tickTimer = setInterval(() => this.refresh(), 1000);
		this.unsubscribeExpired = onSessionExpired(() => this.expire());
		window.addEventListener('focus', this.handleVisibilityChange);
		document.addEventListener('visibilitychange', this.handleVisibilityChange);
		this.openChannel();
	}

	stop(): void {
		this.teardown();
		this.clearStoredMessage();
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

	private isMonitorEnded(): boolean {
		return this.deadlineMs === null || this.status === 'idle' || this.status === 'expired';
	}

	async touch(): Promise<boolean> {
		if (this.isMonitorEnded()) return false;

		const result = await touchSession();

		// O tick de 1s pode ter expirado o monitor durante a requisição. Nesse
		// caso a resposta não deve ressuscitar um estado já encerrado.
		if (this.isMonitorEnded()) return false;

		if (!result.ok) {
			if (result.error.status === 401 && result.error.code === 'session_expired') {
				this.expire();
			}
			return false;
		}

		this.applySession(result.data);
		this.broadcast({
			type: 'touch',
			expiresAt: result.data.expiresAt,
			serverTime: result.data.serverTime
		});
		return true;
	}

	continueSession(): Promise<boolean> {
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

	async logoutNow(fromBroadcast = false): Promise<void> {
		if (!fromBroadcast) this.broadcast({ type: 'logout' });
		this.cleanupLocalData();
		this.stop();
		await logout();
		await goto(resolve('/(public)/login'), { invalidateAll: true });
	}

	private startTracking(throttleMs: number): void {
		this.stopTracking = trackUserActivity(
			() => {
				void this.touch();
			},
			{ throttleMs }
		);
	}

	private applySession(session: SessionInfo, nowMs = Date.now()): void {
		const previousTimeout = this.currentSession?.idleTimeoutSeconds;

		this.currentSession = session;
		this.warningBeforeSeconds = session.warningBeforeSeconds;
		this.deadlineMs = computeDeadlineMs(session, nowMs);
		this.refresh();

		// O touch pode devolver um timeout diferente do inicial: o throttle
		// precisa acompanhar a configuração vigente do servidor.
		if (this.stopTracking && previousTimeout !== session.idleTimeoutSeconds) {
			this.stopTracking();
			this.startTracking(resolveActivityThrottleMs(session.idleTimeoutSeconds));
		}
	}

	private cleanupLocalData(): void {
		clearDraft(this.userId);
		this.clearStoredMessage();
		notificationState.disconnect();
	}

	private clearStoredMessage(): void {
		if (!browser) return;
		try {
			localStorage.removeItem(SESSION_IDLE_STORAGE_KEY);
		} catch {
			// Storage indisponível (modo privado/quota) não impede a limpeza.
		}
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

		if (!browser) return;

		try {
			localStorage.setItem(
				SESSION_IDLE_STORAGE_KEY,
				JSON.stringify({ ...message, sentAt: Date.now() })
			);
		} catch {
			// Falha de storage nunca deve impedir expiração ou logout.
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
			if (this.status !== 'idle') void this.logoutNow(true);
			return;
		}

		if (data.type !== 'touch' || !this.currentSession) return;
		if (this.status === 'idle' || this.status === 'expired') return;

		const session = sanitizeSessionInfo({
			...this.currentSession,
			expiresAt: data.expiresAt,
			serverTime: data.serverTime
		});

		if (session) this.applySession(session);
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
