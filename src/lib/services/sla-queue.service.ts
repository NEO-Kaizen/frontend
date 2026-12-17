import {
	SLA_QUEUE_PATH,
	SLA_QUEUE_PROTOCOL,
	type SlaQueueClientMessage,
	type SlaQueueErrorCode,
	type SlaQueueImpact,
	type SlaQueuePendingSummary,
	type SlaQueueServerMessage
} from '$lib/types/sla-queue';

const EMPTY_PENDING: SlaQueuePendingSummary = {
	janelas: 0,
	solicitacoesDistintas: 0,
	protocolos: []
};
const RECEIPT_PATTERN = /^[a-f0-9]{64}$/;
const BASE_RECONNECT_DELAY_MS = 1_000;
const MAX_RECONNECT_DELAY_MS = 30_000;
const RECONNECT_JITTER_MS = 250;
const MAX_CONSECUTIVE_FAILURES = 5;
const WS_CLOSE_SESSION_REVOKED = 4401;
const WS_CLOSE_ACCESS_REVOKED = 4403;
const IMPACTS: readonly SlaQueueImpact[] = ['composicao', 'ordenacao', 'filtragem'];
const ERROR_CODES: readonly SlaQueueErrorCode[] = [
	'mensagem_invalida',
	'sessao_encerrada',
	'acesso_revogado',
	'interno'
];

export function slaQueueWebSocketUrl(apiUrl: string): string {
	const base = apiUrl.trim().replace(/\/+$/, '');
	if (!base) throw new Error('PUBLIC_API_URL não está definida.');
	if (!/^https?:\/\//i.test(base)) throw new Error('PUBLIC_API_URL deve usar http ou https.');

	const websocketBase = base.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
	return `${websocketBase}${SLA_QUEUE_PATH}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseProtocols(value: unknown): string[] | null {
	if (!Array.isArray(value)) return null;
	if (!value.every((item) => typeof item === 'string' && item.trim().length > 0)) return null;

	return [...new Set(value)].sort();
}

function parsePending(value: unknown): SlaQueuePendingSummary | null {
	if (!isRecord(value)) return null;
	if (!Number.isSafeInteger(value.janelas) || (value.janelas as number) < 0) return null;

	const protocolos = parseProtocols(value.protocolos);
	if (!protocolos) return null;

	return {
		janelas: value.janelas as number,
		solicitacoesDistintas: protocolos.length,
		protocolos
	};
}

/**
 * Valida o frame vindo do backend sem fechar a v1 a campos futuros: campos
 * desconhecidos são ignorados, mas os conhecidos precisam ter o tipo correto.
 */
export function parseSlaQueueMessage(raw: string): SlaQueueServerMessage | null {
	let value: unknown;
	try {
		value = JSON.parse(raw);
	} catch {
		return null;
	}
	if (!isRecord(value) || value.v !== 1 || typeof value.tipo !== 'string') return null;

	if (value.tipo === 'pronto') {
		if (value.custodia !== 'all' && value.custodia !== 'assigned') return null;
		const pendentes = parsePending(value.pendentes);
		if (!pendentes) return null;
		return { v: 1, tipo: 'pronto', custodia: value.custodia, pendentes };
	}

	if (value.tipo === 'janela') {
		if (typeof value.janelaId !== 'string' || !RECEIPT_PATTERN.test(value.janelaId)) return null;
		if (!Number.isSafeInteger(value.inicio) || (value.inicio as number) < 0) return null;
		if (!Number.isSafeInteger(value.fim) || (value.fim as number) < 0) return null;
		const protocolos = parseProtocols(value.protocolos);
		const pendentes = parsePending(value.pendentes);
		if (!protocolos || !pendentes) return null;
		if (typeof value.global !== 'boolean') return null;
		if (!Array.isArray(value.impacto)) return null;
		const impacto = value.impacto.filter((item): item is SlaQueueImpact =>
			IMPACTS.includes(item as SlaQueueImpact)
		);

		return {
			v: 1,
			tipo: 'janela',
			janelaId: value.janelaId,
			inicio: value.inicio as number,
			fim: value.fim as number,
			protocolos,
			solicitacoesDistintas: protocolos.length,
			impacto,
			global: value.global,
			pendentes
		};
	}

	if (value.tipo === 'confirmacao') {
		if (typeof value.janelaId !== 'string' || !RECEIPT_PATTERN.test(value.janelaId)) return null;
		if (typeof value.efetivada !== 'boolean') return null;
		const pendentes = parsePending(value.pendentes);
		if (!pendentes) return null;
		return {
			v: 1,
			tipo: 'confirmacao',
			janelaId: value.janelaId,
			efetivada: value.efetivada,
			pendentes
		};
	}

	if (value.tipo === 'estado') {
		const pendentes = parsePending(value.pendentes);
		if (!pendentes) return null;
		return { v: 1, tipo: 'estado', pendentes };
	}

	if (value.tipo === 'erro') {
		if (!ERROR_CODES.includes(value.codigo as SlaQueueErrorCode)) return null;
		if (typeof value.mensagem !== 'string') return null;
		return {
			v: 1,
			tipo: 'erro',
			codigo: value.codigo as SlaQueueErrorCode,
			mensagem: value.mensagem
		};
	}

	return null;
}

/** Fronteira mínima do socket para testar o cliente sem navegador. */
export interface SlaQueueTransport {
	send(payload: string): void;
	close(): void;
	onOpen(handler: () => void): void;
	onMessage(handler: (payload: string) => void): void;
	onClose(handler: (event: { code: number }) => void): void;
	onError(handler: () => void): void;
}

export type SlaQueueTransportFactory = (url: string, protocol: string) => SlaQueueTransport;

export type SlaQueueStatus = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'stopped';

export interface SlaQueueSnapshot {
	status: SlaQueueStatus;
	pending: SlaQueuePendingSummary;
	hasPending: boolean;
	applying: boolean;
	isProtected: boolean;
	lastSyncedAt: number | null;
	error: string | null;
}

export interface SlaQueueClientOptions {
	url: string;
	/** Efetiva a releitura da fila preservando filtros e paginação. `true` = dados atualizados. */
	apply: () => Promise<boolean>;
	/** Evita atualização automática durante edição, modal ou navegação. */
	canApply?: () => boolean;
	onSnapshot?: (snapshot: SlaQueueSnapshot) => void;
	transportFactory?: SlaQueueTransportFactory;
	schedule?: (delayMs: number, run: () => void) => () => void;
	now?: () => number;
	random?: () => number;
}

export interface SlaQueueClient {
	start(): void;
	stop(): void;
	/** Reconecta agora (online/visível) ou pede retomada se já estiver aberto. */
	wake(): void;
	/** Reavalia a proteção e tenta aplicar pendências automáticas. */
	evaluate(): void;
	/** Ação explícita do usuário: atualiza e confirma se houver pendências. */
	requestRefresh(): void;
	configure(options: Pick<SlaQueueClientOptions, 'apply' | 'canApply'>): void;
	subscribe(listener: (snapshot: SlaQueueSnapshot) => void): () => void;
	snapshot(): SlaQueueSnapshot;
	dispose(): void;
}

function browserTransport(url: string, protocol: string): SlaQueueTransport {
	const socket = new WebSocket(url, protocol);

	return {
		send(payload) {
			if (socket.readyState === WebSocket.OPEN) socket.send(payload);
		},
		close() {
			socket.close();
		},
		onOpen(handler) {
			socket.addEventListener('open', handler);
		},
		onMessage(handler) {
			socket.addEventListener('message', (event) => {
				if (typeof event.data === 'string') handler(event.data);
			});
		},
		onClose(handler) {
			socket.addEventListener('close', (event) => handler({ code: event.code }));
		},
		onError(handler) {
			socket.addEventListener('error', handler);
		}
	};
}

function defaultSchedule(delayMs: number, run: () => void): () => void {
	const timer = setTimeout(run, delayMs);
	return () => clearTimeout(timer);
}

interface TrackedWindow {
	protocols: string[];
	applied: boolean;
}

export function createSlaQueueClient(options: SlaQueueClientOptions): SlaQueueClient {
	const factory = options.transportFactory ?? browserTransport;
	const schedule = options.schedule ?? defaultSchedule;
	const now = options.now ?? Date.now;
	const random = options.random ?? Math.random;

	let applyUpdate = options.apply;
	let canApplyNow = options.canApply ?? (() => true);
	const listeners = new Set<(snapshot: SlaQueueSnapshot) => void>();
	if (options.onSnapshot) listeners.add(options.onSnapshot);

	let transport: SlaQueueTransport | null = null;
	let cancelReconnect: (() => void) | null = null;
	let running = false;
	let attempt = 0;
	let generation = 0;
	/**
	 * Falhas consecutivas sem nenhuma conexão aberta. Interrupção transitória
	 * (o socket chegou a abrir) zera o contador. Ao atingir o limite, o cliente
	 * para e só tenta de novo por evento legítimo: visibilidade, retorno da
	 * rede, foco ou ação explícita. O código 1006, isoladamente, não prova
	 * recusa de autorização e não é classificado como impedimento permanente.
	 */
	let failedConnections = 0;
	let retryAfterLimit = false;

	let serverPending: SlaQueuePendingSummary = EMPTY_PENDING;
	const windows = new Map<string, TrackedWindow>();
	const seen = new Set<string>();
	/** Solicitações cuja janela foi confirmada por outra aba antes desta aplicar. */
	const stale = new Set<string>();

	let applying = false;
	let applyPromise: Promise<void> | null = null;
	let lastSyncedAt: number | null = null;
	let error: string | null = null;
	let status: SlaQueueStatus = 'idle';
	let isProtectedNow = false;

	function computePending(): SlaQueuePendingSummary {
		const protocols = new Set(serverPending.protocolos);
		for (const protocol of stale) protocols.add(protocol);
		const sorted = [...protocols].sort();

		return {
			janelas: serverPending.janelas,
			solicitacoesDistintas: sorted.length,
			protocolos: sorted
		};
	}

	function currentSnapshot(): SlaQueueSnapshot {
		const pending = computePending();

		return {
			status,
			pending,
			hasPending: pending.solicitacoesDistintas > 0,
			applying,
			isProtected: isProtectedNow,
			lastSyncedAt,
			error
		};
	}

	function publish(): void {
		const snapshot = currentSnapshot();
		for (const listener of listeners) listener(snapshot);
	}

	function send(message: SlaQueueClientMessage): void {
		transport?.send(JSON.stringify(message));
	}

	function hasUnappliedWindows(): boolean {
		for (const window of windows.values()) if (!window.applied) return true;
		return false;
	}

	function reconcile(authorizedProtocols: readonly string[]): void {
		const authorized = new Set(authorizedProtocols);

		for (const [receipt, window] of windows) {
			const protocols = window.protocols.filter((protocol) => authorized.has(protocol));
			if (protocols.length === 0) {
				windows.delete(receipt);
				if (!window.applied) {
					for (const protocol of window.protocols) stale.delete(protocol);
				}
			} else if (protocols.length !== window.protocols.length) {
				windows.set(receipt, { ...window, protocols });
			}
		}

		for (const protocol of stale) if (!authorized.has(protocol)) stale.delete(protocol);
	}

	function handleMessage(raw: string): void {
		const message = parseSlaQueueMessage(raw);
		if (!message) return;

		if (message.tipo === 'pronto') {
			// Nova geração de conexão: o servidor reconstrói as pendências do estado.
			seen.clear();
			windows.clear();
			serverPending = message.pendentes;
			publish();
			void applyPending(false);
			return;
		}

		if (message.tipo === 'janela') {
			serverPending = message.pendentes;
			if (!seen.has(message.janelaId)) {
				seen.add(message.janelaId);
				windows.set(message.janelaId, { protocols: [...message.protocolos], applied: false });
			}
			publish();
			void applyPending(false);
			return;
		}

		if (message.tipo === 'confirmacao') {
			const window = windows.get(message.janelaId);
			windows.delete(message.janelaId);
			if (window && !window.applied) {
				// Outra aba confirmou antes desta aplicar: ainda é preciso reler.
				for (const protocol of window.protocols) stale.add(protocol);
			}
			serverPending = message.pendentes;
			publish();
			void applyPending(false);
			return;
		}

		if (message.tipo === 'estado') {
			serverPending = message.pendentes;
			reconcile(message.pendentes.protocolos);
			publish();
			void applyPending(false);
			return;
		}

		error = message.mensagem;
		publish();
	}

	function scheduleReconnect(): void {
		cancelReconnect?.();
		status = 'reconnecting';
		publish();

		const delay =
			Math.min(MAX_RECONNECT_DELAY_MS, BASE_RECONNECT_DELAY_MS * 2 ** attempt) +
			Math.floor(random() * RECONNECT_JITTER_MS);
		attempt += 1;
		cancelReconnect = schedule(delay, () => {
			cancelReconnect = null;
			connect();
		});
	}

	function connect(): void {
		if (!running || transport) return;

		status = attempt === 0 ? 'connecting' : 'reconnecting';
		publish();

		const currentGeneration = ++generation;
		const next = factory(options.url, SLA_QUEUE_PROTOCOL);
		transport = next;
		let opened = false;

		next.onOpen(() => {
			if (currentGeneration !== generation) return;
			opened = true;
			failedConnections = 0;
			retryAfterLimit = false;
			attempt = 0;
			status = 'open';
			error = null;
			publish();
		});

		next.onMessage((payload) => {
			if (currentGeneration === generation) handleMessage(payload);
		});

		next.onClose(({ code }) => {
			if (currentGeneration !== generation) return;

			transport = null;
			for (const window of windows.values()) {
				for (const protocol of window.protocols) stale.add(protocol);
			}
			windows.clear();
			seen.clear();
			serverPending = EMPTY_PENDING;

			if (!running) {
				status = 'stopped';
				publish();
				return;
			}

			if (code === WS_CLOSE_SESSION_REVOKED || code === WS_CLOSE_ACCESS_REVOKED) {
				running = false;
				status = 'stopped';
				retryAfterLimit = false;
				error =
					code === WS_CLOSE_SESSION_REVOKED
						? 'Sessão encerrada. Entre novamente para continuar.'
						: 'Acesso à fila revogado. Verifique suas permissões.';
				publish();
				return;
			}

			failedConnections = opened ? 0 : failedConnections + 1;
			if (failedConnections >= MAX_CONSECUTIVE_FAILURES) {
				running = false;
				status = 'stopped';
				retryAfterLimit = true;
				error =
					'Não foi possível conectar ao monitoramento de SLA. Verifique sua sessão ou tente novamente.';
				publish();
				return;
			}

			scheduleReconnect();
		});

		next.onError(() => {
			if (currentGeneration !== generation) return;
			error = 'Falha na conexão da fila. Tentando novamente…';
			publish();
		});
	}

	async function applyPending(force: boolean): Promise<void> {
		if (applyPromise) return applyPromise;

		isProtectedNow = !canApplyNow();
		const eligible = [...windows.entries()]
			.filter(([, window]) => !window.applied)
			.map(([receipt]) => receipt);
		const staleAtStart = new Set(stale);
		const needsStaleRefresh = staleAtStart.size > 0;

		if (!force && isProtectedNow) {
			publish();
			return;
		}
		if (eligible.length === 0 && !needsStaleRefresh) {
			publish();
			return;
		}

		applying = true;
		publish();

		let succeeded = false;
		const run = (async (): Promise<void> => {
			try {
				succeeded = await applyUpdate();
			} catch {
				succeeded = false;
			}

			if (!succeeded) {
				error = 'Não foi possível atualizar a fila. As pendências foram preservadas.';
				return;
			}

			// Só limpa o que a releitura iniciada cobria; confirmações recebidas
			// durante a espera continuam exigindo outra atualização.
			for (const protocol of staleAtStart) stale.delete(protocol);
			lastSyncedAt = now();
			error = null;

			for (const receipt of eligible) {
				const window = windows.get(receipt);
				if (!window) continue;
				window.applied = true;
				send({ v: 1, tipo: 'confirmacao', janelaId: receipt });
			}
		})();

		applyPromise = run.finally(() => {
			applying = false;
			applyPromise = null;
			publish();

			// Só repete automaticamente depois de sucesso; falha espera ação do
			// usuário ou nova avaliação, sem laço de tentativas.
			if (succeeded && (hasUnappliedWindows() || stale.size > 0) && canApplyNow()) {
				void applyPending(false);
			}
		});

		return applyPromise;
	}

	async function applyWithoutPending(): Promise<void> {
		if (applying) return;

		applying = true;
		publish();
		let succeeded: boolean;
		try {
			succeeded = await applyUpdate();
		} catch {
			succeeded = false;
		}
		if (succeeded) {
			lastSyncedAt = now();
			error = null;
		} else {
			error = 'Não foi possível atualizar a fila.';
		}
		applying = false;
		publish();
	}

	return {
		start() {
			if (running) return;
			running = true;
			failedConnections = 0;
			retryAfterLimit = false;
			connect();
		},
		stop() {
			if (!running && status === 'stopped') return;
			running = false;
			failedConnections = 0;
			retryAfterLimit = false;
			generation += 1;
			cancelReconnect?.();
			cancelReconnect = null;
			transport?.close();
			transport = null;
			windows.clear();
			seen.clear();
			stale.clear();
			serverPending = EMPTY_PENDING;
			status = 'stopped';
			publish();
		},
		wake() {
			if (!running) {
				// Evento legítimo (visibilidade, rede, foco ou ação explícita)
				// reabre a tentativa após o limite; não há timer criando ciclos.
				if (!retryAfterLimit) return;
				retryAfterLimit = false;
				failedConnections = 0;
				attempt = 0;
				running = true;
				connect();
				return;
			}
			if (transport && status === 'open') {
				send({ v: 1, tipo: 'retomada' });
				return;
			}
			if (status === 'reconnecting') {
				cancelReconnect?.();
				cancelReconnect = null;
				connect();
			}
		},
		evaluate() {
			void applyPending(false);
		},
		requestRefresh() {
			if (hasUnappliedWindows() || stale.size > 0) {
				void applyPending(true);
				return;
			}
			void applyWithoutPending();
		},
		configure(next) {
			applyUpdate = next.apply;
			canApplyNow = next.canApply ?? (() => true);
		},
		subscribe(listener) {
			listeners.add(listener);
			listener(currentSnapshot());
			return () => listeners.delete(listener);
		},
		snapshot: currentSnapshot,
		dispose() {
			this.stop();
		}
	};
}

interface Consumer {
	apply: SlaQueueClientOptions['apply'];
	canApply: () => boolean;
}

interface SharedClient {
	client: SlaQueueClient;
	consumers: Map<symbol, Consumer>;
	/** Ordem de aquisição; o consumidor mais recente dirige a releitura. */
	order: symbol[];
}

let sharedClient: SharedClient | null = null;

function activate(shared: SharedClient): void {
	const token = shared.order.at(-1);
	const consumer = token === undefined ? undefined : shared.consumers.get(token);
	if (!consumer) return;
	shared.client.configure({ apply: consumer.apply, canApply: consumer.canApply });
}

/**
 * Uma conexão por aba, compartilhada por consumidores. Cada consumidor mantém
 * sua própria releitura; ao liberar o mais recente, o anterior volta a dirigir
 * o cliente. A última liberação encerra o socket.
 */
export function acquireSlaQueueClient(options: SlaQueueClientOptions): {
	client: SlaQueueClient;
	release: () => void;
} {
	if (!sharedClient) {
		sharedClient = {
			client: createSlaQueueClient({ ...options, onSnapshot: undefined }),
			consumers: new Map(),
			order: []
		};
	}

	const shared = sharedClient;
	const token = Symbol('sla-queue-consumer');
	shared.consumers.set(token, {
		apply: options.apply,
		canApply: options.canApply ?? (() => true)
	});
	shared.order.push(token);
	activate(shared);

	const unsubscribe = options.onSnapshot
		? shared.client.subscribe(options.onSnapshot)
		: () => undefined;
	shared.client.start();
	let released = false;

	return {
		client: shared.client,
		release: () => {
			if (released) return;
			released = true;
			unsubscribe();
			shared.consumers.delete(token);
			shared.order = shared.order.filter((candidate) => candidate !== token);
			if (shared.consumers.size === 0) {
				shared.client.dispose();
				if (sharedClient === shared) sharedClient = null;
			} else {
				activate(shared);
			}
		}
	};
}

/** Reset entre testes; nunca usado pela aplicação. */
export function resetSlaQueueClient(): void {
	sharedClient?.client.dispose();
	sharedClient = null;
}
