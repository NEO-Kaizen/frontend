import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

function parseLoopbackOrigin(value: string): URL {
	let origin: URL;
	try {
		origin = new URL(value);
	} catch {
		throw new Error(
			`Use E2E_DUPLICATE_API_URL com localhost/127.0.0.1 e porta explícita (atual: ${value}).`
		);
	}
	if (!['localhost', '127.0.0.1'].includes(origin.hostname) || !origin.port) {
		throw new Error(
			`Use E2E_DUPLICATE_API_URL com localhost/127.0.0.1 e porta explícita (atual: ${value}).`
		);
	}
	return origin;
}

export const E2E_DUPLICATE_API_ORIGIN = parseLoopbackOrigin(
	process.env.E2E_DUPLICATE_API_URL ?? 'http://localhost:43175'
);
export const E2E_DUPLICATE_FRONTEND_PORT = Number(process.env.E2E_DUPLICATE_FRONTEND_PORT ?? 5197);

if (!Number.isInteger(E2E_DUPLICATE_FRONTEND_PORT) || E2E_DUPLICATE_FRONTEND_PORT <= 0) {
	throw new Error(
		`Use E2E_DUPLICATE_FRONTEND_PORT com uma porta válida (atual: ${process.env.E2E_DUPLICATE_FRONTEND_PORT}).`
	);
}

export const E2E_DUPLICATE_FRONTEND_ORIGIN = `http://${E2E_DUPLICATE_API_ORIGIN.hostname}:${E2E_DUPLICATE_FRONTEND_PORT}`;
export const DUPLICATE_SESSION_COOKIE = 'session_id';
export const E2E_SESSION_VALUE = 'e2e-duplicate-triage-session';

export const TRIAGE_PROTOCOL = 'MAAT-E2E-1001';
export const MAPPING_PROTOCOL = 'MAAT-E2E-1002';

const FIXED_NOW = '2026-12-18T12:00:00.000Z';

type StatusMode = 'none' | 'free' | 'conclusion_only';

interface MockStatus {
	id: number;
	name: string;
	isCore: boolean;
	isPublic: boolean;
	isTerminal: boolean;
	isPaused: boolean;
	isDuplicateCorpusEligible: boolean;
	triageMode: StatusMode;
	mappingMode: StatusMode;
	isRestricted: boolean;
	tone: 'error' | 'success' | 'info' | 'warning' | 'neutral';
	isActive: boolean;
}

export interface MockRequestLog {
	method: string;
	path: string;
	body?: unknown;
}

function defaultStatuses(): MockStatus[] {
	const status = (id: number, name: string, overrides: Partial<MockStatus> = {}): MockStatus => ({
		id,
		name,
		isCore: false,
		isPublic: false,
		isTerminal: false,
		isPaused: false,
		isDuplicateCorpusEligible: true,
		triageMode: 'none',
		mappingMode: 'none',
		isRestricted: false,
		tone: 'neutral',
		isActive: true,
		...overrides
	});

	return [
		status(1, 'Solicitação enviada', { isCore: true, isPublic: true }),
		status(2, 'Aguardando triagem', { isPublic: true, tone: 'info' }),
		status(3, 'Em triagem', {
			isCore: true,
			isPublic: true,
			triageMode: 'free',
			tone: 'info'
		}),
		status(4, 'Pendente de informações', {
			isCore: true,
			isPublic: true,
			isPaused: true,
			triageMode: 'free',
			mappingMode: 'free',
			tone: 'warning'
		}),
		status(5, 'Aguardando mapeamento', {
			isPublic: true,
			triageMode: 'conclusion_only',
			tone: 'info'
		}),
		status(6, 'Mapeamento agendado', {
			isCore: true,
			mappingMode: 'conclusion_only',
			tone: 'info'
		}),
		status(7, 'Em mapeamento', {
			isCore: true,
			isPublic: true,
			mappingMode: 'free',
			tone: 'info'
		}),
		status(8, 'Em análise de viabilidade', {
			triageMode: 'free',
			mappingMode: 'free',
			tone: 'info'
		}),
		status(9, 'Elegível', {
			triageMode: 'conclusion_only',
			mappingMode: 'conclusion_only',
			tone: 'success'
		}),
		status(10, 'Não elegível', {
			isDuplicateCorpusEligible: false,
			triageMode: 'conclusion_only',
			mappingMode: 'conclusion_only',
			tone: 'error'
		}),
		status(11, 'Priorizado', {
			isRestricted: true,
			tone: 'warning'
		}),
		status(12, 'Backlog', {
			triageMode: 'conclusion_only',
			mappingMode: 'conclusion_only'
		}),
		status(13, 'Direcionado para outra área', {
			isDuplicateCorpusEligible: false,
			triageMode: 'conclusion_only',
			mappingMode: 'conclusion_only'
		}),
		status(14, 'Em desenvolvimento', { triageMode: 'free', tone: 'info' }),
		status(15, 'Em homologação', { triageMode: 'free', tone: 'info' }),
		status(16, 'Concluído', {
			isCore: true,
			isPublic: true,
			isTerminal: true,
			triageMode: 'conclusion_only',
			mappingMode: 'conclusion_only',
			tone: 'success'
		}),
		status(17, 'Cancelado', {
			isCore: true,
			isPublic: true,
			isTerminal: true,
			isDuplicateCorpusEligible: false,
			triageMode: 'conclusion_only',
			mappingMode: 'conclusion_only',
			tone: 'error'
		}),
		status(19, 'Duplicada', {
			isTerminal: true,
			isDuplicateCorpusEligible: false,
			triageMode: 'conclusion_only'
		})
	];
}

function permissionsFor(entries: Array<[string, string]>): Array<{ key: string; custody: string }> {
	return entries.map(([key, custody]) => ({ key, custody }));
}

const sessionPermissions = permissionsFor([
	['request:create', 'global'],
	['request:track', 'own'],
	['request:read', 'all'],
	['request:write', 'all'],
	['request:assign', 'all'],
	['request:status_change', 'all'],
	['request:status_override', 'all'],
	['request:sla_pause', 'all'],
	['queue:read', 'all'],
	['queue:export', 'all'],
	['reports:read', 'global'],
	['triage:read', 'all'],
	['triage:write', 'all'],
	['mapping:read', 'all'],
	['mapping:write', 'all'],
	['prioritization:write', 'all'],
	['pending_item:read', 'all'],
	['pending_item:write', 'all'],
	['pending_item:review', 'all'],
	['pending_item:respond', 'own'],
	['internal_note:read', 'all'],
	['internal_note:write', 'all'],
	['audit:read', 'all'],
	['assignee_directory:read', 'global'],
	['user:read', 'global'],
	['user:manage', 'global'],
	['profile:read', 'global'],
	['profile:manage', 'global'],
	['theme:read', 'global'],
	['theme:manage', 'global'],
	['category:read', 'global'],
	['category:manage', 'global'],
	['status:read', 'global'],
	['status:manage', 'global'],
	['portal_setting:read', 'global'],
	['portal_setting:manage', 'global'],
	['prioritization_config:read', 'global'],
	['prioritization_config:manage', 'global'],
	['conversation:read', 'all'],
	['conversation:write', 'all'],
	['conversation:reply', 'own'],
	['sla_policy:read', 'global'],
	['sla_policy:manage', 'global']
]);

const sessionPayload = {
	id: 'e2e-admin',
	name: 'Admin Fictício',
	email: 'admin@exemplo.invalid',
	avatarUrl: null,
	profile: { id: 'e2e-admin-profile', name: 'Administrador', isRoot: false },
	mustChangePassword: false,
	permissions: sessionPermissions,
	session: {
		idleTimeoutSeconds: 86_400,
		warningBeforeSeconds: 60,
		expiresAt: '2099-01-01T00:00:00.000Z',
		serverTime: FIXED_NOW
	}
};

interface RequestState {
	protocol: string;
	status: string;
	publicStatus: string;
	triage: Record<string, unknown> | null;
	lastTechnicalMessage: string | null;
	internal: Record<string, unknown>;
}

function makeInternal(protocol: string, status: string): Record<string, unknown> {
	return {
		protocol,
		status,
		priority: 'Alta',
		prioritization: {
			score: 30,
			maxScore: 50,
			label: 'Alta',
			notes: {},
			justification: 'Prioridade calculada no mock E2E.'
		},
		assignee: { id: 'e2e-admin', name: 'Admin Fictício', email: 'admin@exemplo.invalid' },
		mappingAssignee: null,
		assigneeDeadline: null,
		correctionAlert: null,
		requester: {
			fullName: 'Pessoa Solicitante',
			corporateEmail: 'pessoa@exemplo.invalid',
			area: 'Operações',
			department: 'Atendimento',
			manager: 'Gestor Fictício',
			additionalContact: ''
		},
		demand: {
			title: 'Demanda fictícia de teste',
			requestType: 'Melhoria',
			category: 'Melhoria de processo',
			processName: 'Processo fictício',
			description: 'Descrição fictícia para o teste E2E.',
			problem: 'Problema fictício para o teste E2E.',
			expectedResult: 'Resultado fictício para o teste E2E.',
			justification: 'Justificativa fictícia para o teste E2E.'
		},
		operational: {
			processDescription: 'Processo fictício.',
			processSteps: '1. Etapa fictícia',
			systemsUsed: 'Sistema fictício',
			executionFrequency: 'Mensal',
			volumetry: '10',
			peopleInvolved: 2,
			averageExecutionTime: '1 hora',
			monthlyEffortHours: 2,
			hasManualControls: 'Não',
			mainRisks: 'Risco fictício.',
			clientImpact: 'Baixo',
			operationalImpact: 'Médio',
			desiredDeadline: '2027-01-15',
			perceivedCriticality: 'Média'
		},
		complementary: {
			hasProcessDocumentation: 'Sim',
			hasSimilarSolution: false,
			dependsOnOtherAreas: 'Não',
			handlesRestrictedInfo: 'Não'
		},
		schedulePreferences: null,
		mappingDate: null,
		meeting: null,
		attachments: [],
		openedAt: '2026-12-01T10:00:00.000Z',
		lastUpdate: '2026-12-01T10:00:00.000Z',
		lastExternalUpdateAt: '2026-12-01T10:00:00.000Z',
		lastTechnicalMessage: null,
		internalObservations: null,
		triage: null
	};
}

function makeRequestState(protocol: string, status: string): RequestState {
	return {
		protocol,
		status,
		publicStatus: status,
		triage: null,
		lastTechnicalMessage: null,
		internal: makeInternal(protocol, status)
	};
}

async function readBody(request: IncomingMessage): Promise<unknown> {
	const chunks: Buffer[] = [];
	for await (const chunk of request) {
		chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
	}
	if (chunks.length === 0) return undefined;
	const raw = Buffer.concat(chunks).toString('utf8');
	if (!raw.trim()) return undefined;
	try {
		return JSON.parse(raw);
	} catch {
		return raw;
	}
}

export class DuplicateTriageMockApi {
	private server: Server | undefined;
	private statuses: MockStatus[] = defaultStatuses();
	private requests = new Map<string, RequestState>();
	readonly requestsLog: MockRequestLog[] = [];

	start(): Promise<void> {
		this.reset();
		this.server = createServer((request, response) => {
			void this.handle(request, response);
		});
		return new Promise((resolve, reject) => {
			this.server?.once('error', reject);
			this.server?.listen(
				Number(E2E_DUPLICATE_API_ORIGIN.port),
				E2E_DUPLICATE_API_ORIGIN.hostname,
				() => resolve()
			);
		});
	}

	stop(): Promise<void> {
		return new Promise((resolve, reject) => {
			if (!this.server) return resolve();
			this.server.close((error) => (error ? reject(error) : resolve()));
			this.server = undefined;
		});
	}

	reset(): void {
		this.statuses = defaultStatuses();
		this.requests.clear();
		this.requestsLog.splice(0, this.requestsLog.length);
		this.requests.set(TRIAGE_PROTOCOL, makeRequestState(TRIAGE_PROTOCOL, 'Em triagem'));
		this.requests.set(MAPPING_PROTOCOL, makeRequestState(MAPPING_PROTOCOL, 'Em mapeamento'));
	}

	private send(
		response: ServerResponse,
		status: number,
		body: unknown,
		headers: Record<string, string> = {}
	): void {
		response.writeHead(status, {
			'Content-Type': 'application/json',
			'Access-Control-Allow-Origin': E2E_DUPLICATE_FRONTEND_ORIGIN,
			'Access-Control-Allow-Credentials': 'true',
			'Access-Control-Allow-Headers': 'Content-Type, X-Requester-Identity',
			'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
			Vary: 'Origin',
			...headers
		});
		response.end(body === undefined ? '' : JSON.stringify(body));
	}

	private trackingDetails(state: RequestState): Record<string, unknown> {
		const internal = state.internal as {
			requester: Record<string, unknown>;
			demand: Record<string, unknown>;
			operational: Record<string, unknown>;
			complementary: Record<string, unknown>;
		};
		return {
			mode: 'authenticated',
			details: {
				protocol: state.protocol,
				status: state.publicStatus,
				openedAt: '2026-12-01T10:00:00.000Z',
				lastUpdate: '2026-12-01T10:00:00.000Z',
				meeting: null,
				lastTechnicalMessage: state.lastTechnicalMessage,
				requester: internal.requester,
				demand: internal.demand,
				impacts: {
					mainRisks: internal.operational.mainRisks,
					clientImpact: internal.operational.clientImpact,
					operationalImpact: internal.operational.operationalImpact,
					perceivedCriticality: internal.operational.perceivedCriticality,
					desiredDeadline: internal.operational.desiredDeadline
				},
				operational: {
					...internal.operational,
					mainRisks: internal.operational.mainRisks,
					clientImpact: internal.operational.clientImpact,
					operationalImpact: internal.operational.operationalImpact,
					perceivedCriticality: internal.operational.perceivedCriticality,
					desiredDeadline: internal.operational.desiredDeadline
				},
				complementary: internal.complementary,
				canEdit: false,
				canCancel: false,
				canReopen: false,
				attachments: [],
				schedulePreferences: null,
				mappingDate: null
			}
		};
	}

	private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
		const url = new URL(request.url ?? '/', E2E_DUPLICATE_API_ORIGIN.origin);
		const path = url.pathname;
		const method = request.method ?? 'GET';

		if (method === 'OPTIONS') {
			this.send(response, 204, undefined);
			return;
		}

		const body = method === 'GET' || method === 'HEAD' ? undefined : await readBody(request);
		this.requestsLog.push({ method, path, body });

		if (path === '/auth/me' && method === 'GET') {
			if (
				(request.headers.cookie ?? '').includes(`${DUPLICATE_SESSION_COOKIE}=${E2E_SESSION_VALUE}`)
			) {
				this.send(response, 200, sessionPayload);
			} else {
				this.send(response, 401, {
					statusCode: 401,
					message: 'Sessão inválida',
					code: 'unauthenticated'
				});
			}
			return;
		}

		if (path === '/portal-config' && method === 'GET') {
			this.send(response, 200, { statuses: this.statuses });
			return;
		}

		if (path === '/portal-config/statuses' && method === 'PATCH') {
			const payload = body as { statuses?: MockStatus[] } | undefined;
			if (!payload?.statuses) {
				this.send(response, 400, { statusCode: 400, message: 'Lista de status obrigatória.' });
				return;
			}
			this.statuses = payload.statuses;
			this.send(response, 200, { statuses: this.statuses });
			return;
		}

		if (path === '/portal-config/duplicates' && method === 'GET') {
			this.send(response, 200, { enabled: false, completedWindowMonths: 3 });
			return;
		}

		if (path === '/notifications/unread-count' && method === 'GET') {
			this.send(response, 200, { unreadCount: 0 });
			return;
		}

		if (path === '/notifications' && method === 'GET') {
			this.send(response, 200, { items: [], nextCursor: null });
			return;
		}

		if (path === '/queue/metrics' && method === 'GET') {
			const items = [...this.requests.values()];
			this.send(response, 200, {
				totalRequests: items.length,
				unassignedRequests: 0,
				inProgressRequests: items.filter((item) => item.status === 'Em triagem').length,
				overdueRequests: 0
			});
			return;
		}

		if (path === '/queue' && method === 'GET') {
			const data = [...this.requests.values()].map((state) => ({
				protocol: state.protocol,
				createdAt: '2026-12-01T10:00:00.000Z',
				demandTitle: 'Demanda fictícia de teste',
				processName: 'Processo fictício',
				priority: 'Alta',
				status: state.status,
				assignee: 'Admin Fictício',
				requesterName: 'Pessoa Solicitante',
				mappingAssignee: null,
				requesterAvatarUrl: null,
				requesterEmail: 'pessoa@exemplo.invalid',
				assigneeId: 'e2e-admin'
			}));
			this.send(response, 200, {
				data,
				page: 1,
				pageSize: 5,
				total: data.length,
				totalPages: 1,
				assignees: [{ id: 'e2e-admin', name: 'Admin Fictício' }],
				departments: ['Atendimento']
			});
			return;
		}

		const queueMappingMatch = path.match(/^\/queue\/requests\/([^/]+)\/mapping$/);
		if (queueMappingMatch && method === 'GET') {
			this.send(response, 200, null);
			return;
		}

		const appointmentsMatch = path.match(/^\/queue\/requests\/([^/]+)\/mapping\/appointments$/);
		if (appointmentsMatch && method === 'GET') {
			this.send(response, 200, {
				protocol: decodeURIComponent(appointmentsMatch[1]),
				appointments: [],
				history: []
			});
			return;
		}

		const requestMatch = path.match(
			/^\/requests\/([^/]+)\/(internal|triage|tracking|internal-notes|pending-items)$/
		);
		if (requestMatch) {
			const protocol = decodeURIComponent(requestMatch[1]);
			const resource = requestMatch[2];
			const state = this.requests.get(protocol);
			if (!state) {
				this.send(response, 404, { statusCode: 404, message: 'Solicitação não encontrada' });
				return;
			}

			if (resource === 'internal' && method === 'GET') {
				this.send(response, 200, {
					...state.internal,
					status: state.status,
					triage: state.triage,
					lastTechnicalMessage: state.lastTechnicalMessage
				});
				return;
			}

			if (resource === 'triage' && method === 'GET') {
				this.send(response, 200, state.triage);
				return;
			}

			if (resource === 'triage' && method === 'POST') {
				const payload = (body ?? {}) as Record<string, unknown>;
				const target = this.statuses.find((status) => status.id === payload.exitStatus);
				if (!target) {
					this.send(response, 422, {
						statusCode: 422,
						message: 'Status de saída inválido para a Triagem.'
					});
					return;
				}
				state.status = target.name;
				if (target.isPublic) state.publicStatus = target.name;
				state.triage = {
					...payload,
					id: 'e2e-triage-id',
					assignee: { id: 'e2e-admin', name: 'Admin Fictício', email: 'admin@exemplo.invalid' }
				};
				if (target.isPublic && typeof payload.lastTechnicalMessage === 'string') {
					state.lastTechnicalMessage = payload.lastTechnicalMessage;
				}
				this.send(response, 201, state.triage);
				return;
			}

			if (resource === 'tracking' && method === 'GET') {
				const details = this.trackingDetails(state);
				this.send(response, 200, details);
				return;
			}

			if (resource === 'internal-notes' && method === 'GET') {
				this.send(response, 200, {
					items: [],
					nextCursor: null,
					unseenCount: 0,
					triages: [],
					mappings: []
				});
				return;
			}

			if (resource === 'pending-items' && method === 'GET') {
				this.send(response, 200, { batchId: null, requestAttachment: false, items: [] });
				return;
			}
		}

		this.send(response, 404, { statusCode: 404, message: 'Rota não mockada no E2E.' });
	}
}
