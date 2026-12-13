import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import {
	DEFAULT_SLA_CALENDAR,
	DEFAULT_SLA_CONSUMPTION_TRIGGERS
} from '../../../src/lib/config/sla-policy.defaults';
import {
	SLA_PRIORITY_IDS,
	type SlaPolicyActiveResponse,
	type SlaPolicyVersionResponse,
	type SlaPolicyVersionSummary
} from '../../../src/lib/types/sla-policy';

function parseLoopbackOrigin(value: string): URL {
	let origin: URL;
	try {
		origin = new URL(value);
	} catch {
		throw new Error(
			`Use E2E_SLA_API_URL com localhost/127.0.0.1 e porta explícita (atual: ${value}).`
		);
	}
	if (!['localhost', '127.0.0.1'].includes(origin.hostname) || !origin.port) {
		throw new Error(
			`Use E2E_SLA_API_URL com localhost/127.0.0.1 e porta explícita (atual: ${value}).`
		);
	}
	return origin;
}

export const E2E_SLA_API_ORIGIN = parseLoopbackOrigin(
	process.env.E2E_SLA_API_URL ?? 'http://localhost:43173'
);
export const E2E_SLA_FRONTEND_PORT = Number(process.env.E2E_SLA_FRONTEND_PORT ?? 5174);

if (!Number.isInteger(E2E_SLA_FRONTEND_PORT) || E2E_SLA_FRONTEND_PORT <= 0) {
	throw new Error(
		`Use E2E_SLA_FRONTEND_PORT com uma porta válida (atual: ${process.env.E2E_SLA_FRONTEND_PORT}).`
	);
}

// App e mock precisam compartilhar o host para o cookie de sessão ser same-site.
export const E2E_SLA_FRONTEND_ORIGIN = `http://${E2E_SLA_API_ORIGIN.hostname}:${E2E_SLA_FRONTEND_PORT}`;

export const SLA_SESSION_COOKIE = 'session_id';

const FIXED_NOW = '2026-12-09T12:00:00.000Z';

const corsHeaders = {
	'Access-Control-Allow-Origin': E2E_SLA_FRONTEND_ORIGIN,
	'Access-Control-Allow-Credentials': 'true',
	'Access-Control-Allow-Headers': 'Content-Type',
	'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
	Vary: 'Origin'
};

export type SlaUserKind = 'admin' | 'reader' | 'none';

export interface SlaMockOptions {
	user?: SlaUserKind;
	activeMissing?: boolean;
	initialDraft?: boolean;
	saveError?: { fields: Record<string, string> };
	activationError?: { code: string };
}

export interface SlaMockRequest {
	method: string;
	path: string;
	url: string;
	body?: unknown;
}

function makeVersion(
	versionId: number,
	state: SlaPolicyVersionResponse['state'],
	justification: string
): SlaPolicyVersionResponse {
	const active = state === 'active';
	return {
		versionId,
		versionNumber: versionId,
		state,
		justification,
		createdBy: 'e2e-admin',
		createdAt: FIXED_NOW,
		activatedBy: active ? 'e2e-admin' : null,
		activatedAt: active ? FIXED_NOW : null,
		effectiveFrom: active ? FIXED_NOW.slice(0, 10) : null,
		cutoverAt: active ? FIXED_NOW : null,
		stages: (['assignment', 'triage', 'mapping', 'development', 'homologation'] as const).map(
			(stageKey) => ({ stageKey, slaEnabled: true })
		),
		targets: [
			...(['assignment_triage', 'assignment_mapping'] as const).flatMap((context) =>
				SLA_PRIORITY_IDS.map((priorityId) => ({
					stageKey: 'assignment' as const,
					context,
					priorityId,
					targetMinutes: 240
				}))
			),
			...(['triage', 'mapping', 'homologation'] as const).flatMap((stageKey) =>
				SLA_PRIORITY_IDS.map((priorityId) => ({
					stageKey,
					context: null,
					priorityId,
					targetMinutes: 480
				}))
			)
		],
		development: { defaultHours: 40, minHours: 4, maxHours: 160 },
		calendar: structuredClone(DEFAULT_SLA_CALENDAR),
		consumptionTriggers: structuredClone(DEFAULT_SLA_CONSUMPTION_TRIGGERS)
	};
}

function toActive(version: SlaPolicyVersionResponse): SlaPolicyActiveResponse {
	return {
		...version,
		state: 'active',
		activatedBy: version.activatedBy ?? 'e2e-admin',
		activatedAt: version.activatedAt ?? FIXED_NOW,
		effectiveFrom: version.effectiveFrom ?? FIXED_NOW.slice(0, 10),
		cutoverAt: version.cutoverAt ?? FIXED_NOW
	};
}

function toSummary(version: SlaPolicyVersionResponse): SlaPolicyVersionSummary {
	const { versionId, versionNumber, state, justification, createdBy, createdAt } = version;
	return {
		versionId,
		versionNumber,
		state,
		justification,
		createdBy,
		createdAt,
		activatedBy: version.activatedBy,
		activatedAt: version.activatedAt,
		effectiveFrom: version.effectiveFrom,
		cutoverAt: version.cutoverAt
	};
}

export function sessionPayload(user: SlaUserKind): Record<string, unknown> {
	const permissions =
		user === 'admin'
			? [
					{ key: 'sla_policy:manage', custody: 'global' },
					{ key: 'sla_policy:read', custody: 'global' }
				]
			: user === 'reader'
				? [{ key: 'sla_policy:read', custody: 'global' }]
				: [];

	return {
		id: 'e2e-user',
		name: 'Administrador Fictício',
		email: 'admin@exemplo.invalid',
		avatarUrl: null,
		profile: { id: 'e2e-profile', name: 'Administrador', isRoot: false },
		mustChangePassword: false,
		permissions,
		session: {
			idleTimeoutSeconds: 86_400,
			warningBeforeSeconds: 60,
			expiresAt: '2099-01-01T00:00:00.000Z',
			serverTime: FIXED_NOW
		}
	};
}

export class SlaPolicyMockApi {
	private server: Server | undefined;
	private options: SlaMockOptions = {};
	private versions: SlaPolicyVersionResponse[] = [];
	private nextVersionId = 2;
	readonly requests: SlaMockRequest[] = [];

	start(): Promise<void> {
		this.server = createServer((request, response) => {
			void this.handle(request, response);
		});
		return new Promise((resolve, reject) => {
			this.server?.once('error', reject);
			this.server?.listen(Number(E2E_SLA_API_ORIGIN.port), () => {
				this.server?.removeListener('error', reject);
				resolve();
			});
		});
	}

	stop(): Promise<void> {
		if (!this.server?.listening) return Promise.resolve();
		this.server.closeAllConnections();
		return new Promise((resolve, reject) => {
			this.server?.close((error) => (error ? reject(error) : resolve()));
		});
	}

	reset(options: SlaMockOptions = {}): void {
		this.options = options;
		this.versions = [makeVersion(1, 'active', 'Versão de fábrica')];
		this.nextVersionId = 2;
		if (options.initialDraft) {
			this.versions.unshift(makeVersion(2, 'draft', 'Rascunho E2E'));
			this.nextVersionId = 3;
		}
		this.requests.length = 0;
	}

	private send(response: ServerResponse, status: number, body: unknown): void {
		response.writeHead(status, {
			...corsHeaders,
			'Content-Type': 'application/json',
			'Cache-Control': 'no-store'
		});
		response.end(JSON.stringify(body));
	}

	private readBody(request: IncomingMessage): Promise<unknown> {
		return new Promise((resolve, reject) => {
			let raw = '';
			request.on('data', (chunk: Buffer) => {
				raw += chunk.toString();
			});
			request.on('end', () => {
				try {
					resolve(raw ? JSON.parse(raw) : {});
				} catch (error) {
					reject(error);
				}
			});
			request.on('error', reject);
		});
	}

	private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
		const url = new URL(request.url ?? '/', E2E_SLA_API_ORIGIN);
		const method = request.method ?? 'GET';

		if (method === 'OPTIONS') {
			response.writeHead(204, corsHeaders);
			response.end();
			return;
		}

		const captured: SlaMockRequest = { method, path: url.pathname, url: request.url ?? '' };
		this.requests.push(captured);

		if (url.pathname === '/auth/me') {
			this.send(response, 200, sessionPayload(this.options.user ?? 'admin'));
			return;
		}
		if (url.pathname === '/notifications/unread-count') {
			this.send(response, 200, { unreadCount: 0 });
			return;
		}
		if (url.pathname === '/notifications') {
			this.send(response, 200, { items: [], nextCursor: null });
			return;
		}
		if (url.pathname === '/portal-config') {
			this.send(response, 200, {});
			return;
		}

		if (url.pathname === '/sla-policy' && method === 'GET') {
			const active = this.versions.find((version) => version.state === 'active');
			if (this.options.activeMissing || !active) {
				this.send(response, 404, {
					message: 'Nenhuma versão vigente.',
					code: 'sla_policy_no_active_version'
				});
				return;
			}
			this.send(response, 200, toActive(active));
			return;
		}

		if (url.pathname === '/sla-policy/timezones' && method === 'GET') {
			this.send(response, 200, { data: ['America/Sao_Paulo', 'America/Manaus', 'UTC'] });
			return;
		}

		if (url.pathname === '/sla-policy/versions' && method === 'GET') {
			const state = url.searchParams.get('state');
			const page = Math.max(Number(url.searchParams.get('page') ?? '1'), 1);
			const pageSize = Math.max(Number(url.searchParams.get('pageSize') ?? '20'), 1);
			const filtered = state
				? this.versions.filter((version) => version.state === state)
				: this.versions;
			const totalPages = Math.max(Math.ceil(filtered.length / pageSize), 1);
			const currentPage = Math.min(page, totalPages);
			const start = (currentPage - 1) * pageSize;
			this.send(response, 200, {
				data: filtered.slice(start, start + pageSize).map(toSummary),
				page: currentPage,
				pageSize,
				total: filtered.length,
				totalPages
			});
			return;
		}

		const versionMatch = /^\/sla-policy\/versions\/(\d+)$/.exec(url.pathname);
		const activationMatch = /^\/sla-policy\/versions\/(\d+)\/activate$/.exec(url.pathname);

		if (versionMatch && method === 'GET') {
			const version = this.versions.find((item) => String(item.versionId) === versionMatch[1]);
			if (!version) {
				this.send(response, 404, {
					message: 'Versão não encontrada.',
					code: 'sla_policy_version_not_found'
				});
				return;
			}
			this.send(response, 200, version);
			return;
		}

		if (url.pathname === '/sla-policy/versions' && method === 'POST') {
			const body = await this.readBody(request);
			captured.body = body;
			const payload = body as { justification?: string; stages?: unknown[]; targets?: unknown[] };
			const justification = payload.justification?.trim() ?? '';
			const invalid = !justification || payload.stages?.length !== 5 || !payload.targets?.length;
			if (this.options.saveError || invalid) {
				this.send(response, 400, {
					message: 'Revise os campos destacados.',
					code: 'validation_error',
					fields: this.options.saveError?.fields ?? { justification: 'Campo obrigatório.' }
				});
				return;
			}
			const version = makeVersion(this.nextVersionId, 'draft', justification);
			this.nextVersionId += 1;
			this.versions.unshift({
				...version,
				stages: structuredClone(payload.stages) as typeof version.stages,
				targets: structuredClone(payload.targets) as typeof version.targets
			});
			this.send(response, 201, this.versions[0]);
			return;
		}

		if (activationMatch && method === 'POST') {
			captured.body = await this.readBody(request);
			const version = this.versions.find((item) => String(item.versionId) === activationMatch[1]);
			if (!version) {
				this.send(response, 404, {
					message: 'Versão não encontrada.',
					code: 'sla_policy_version_not_found'
				});
				return;
			}
			if (this.options.activationError) {
				this.send(response, 409, {
					message: 'Conflito técnico na ativação.',
					code: this.options.activationError.code
				});
				return;
			}
			this.versions = this.versions.map((item) => {
				if (item.versionId === version.versionId) return toActive(item);
				if (item.state === 'active') return { ...item, state: 'superseded' as const };
				return item;
			});
			const activated = this.versions.find((item) => item.versionId === version.versionId);
			this.send(response, 200, toActive(activated ?? version));
			return;
		}

		this.send(response, 200, {});
	}
}
