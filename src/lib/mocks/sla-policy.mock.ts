import { ApiError } from '$lib/types/result';
import {
	DEFAULT_SLA_CALENDAR,
	DEFAULT_SLA_CONSUMPTION_TRIGGERS,
	DEFAULT_SLA_DEVELOPMENT_PARAMS,
	DEFAULT_SLA_MATRIX,
	DEFAULT_SLA_STAGE_ENABLED
} from '$lib/config/sla-policy.defaults';
import type {
	CreateSlaPolicyVersionRequest,
	ListSlaPolicyVersionsQuery,
	SlaAssignmentContext,
	SlaMatrixValues,
	SlaPolicyActiveResponse,
	SlaPolicyState,
	SlaPolicyVersionListResponse,
	SlaPolicyVersionResponse,
	SlaPriorityId
} from '$lib/types/sla-policy';

const MOCK_LATENCY_MS = 250;
const DEFAULT_PAGE_SIZE = 20;

const PRIORITY_IDS = [1, 2, 3, 4] as const;
const TARGET_STAGES = ['assignment', 'triage', 'mapping', 'homologation'] as const;

let versions: SlaPolicyVersionResponse[] = [factoryVersion(1, null)];
let nextVersionId = 2;

function factoryVersion(versionId: number, justification: string | null): SlaPolicyVersionResponse {
	const now = new Date().toISOString();
	const stages = (['assignment', 'triage', 'mapping', 'development', 'homologation'] as const).map(
		(stageKey) => ({ stageKey, slaEnabled: DEFAULT_SLA_STAGE_ENABLED[stageKey] })
	);
	const targets = TARGET_STAGES.flatMap((stageKey) =>
		PRIORITY_IDS.map((priorityId) => {
			const context: SlaAssignmentContext | null =
				stageKey === 'assignment'
					? priorityId % 2 === 0
						? 'assignment_triage'
						: 'assignment_mapping'
					: null;
			const values: SlaMatrixValues =
				stageKey === 'assignment'
					? DEFAULT_SLA_MATRIX.assignment[context === 'assignment_triage' ? 'triage' : 'mapping']
					: DEFAULT_SLA_MATRIX[stageKey];
			const hours = values[priorityName(priorityId)];
			return {
				stageKey,
				context,
				priorityId,
				targetMinutes: Math.round(hours * 60)
			};
		})
	);

	return {
		versionId,
		versionNumber: versionId,
		state: 'active',
		justification: justification ?? 'Versão de fábrica da política de SLA.',
		createdBy: 'seed',
		createdAt: now,
		activatedBy: 'seed',
		activatedAt: now,
		effectiveFrom: now.slice(0, 10),
		cutoverAt: now,
		stages,
		targets,
		development: structuredClone(DEFAULT_SLA_DEVELOPMENT_PARAMS),
		calendar: structuredClone(DEFAULT_SLA_CALENDAR),
		consumptionTriggers: structuredClone(DEFAULT_SLA_CONSUMPTION_TRIGGERS)
	};
}

function priorityName(id: SlaPriorityId): keyof SlaMatrixValues {
	return id === 1 ? 'low' : id === 2 ? 'medium' : id === 3 ? 'high' : 'critical';
}

function delay(): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, MOCK_LATENCY_MS));
}

function activeVersion(): SlaPolicyVersionResponse | undefined {
	return versions.find((version) => version.state === 'active');
}

function summary(version: SlaPolicyVersionResponse): SlaPolicyVersionListResponse['data'][number] {
	return {
		versionId: version.versionId,
		versionNumber: version.versionNumber,
		state: version.state,
		justification: version.justification,
		createdBy: version.createdBy,
		createdAt: version.createdAt,
		activatedBy: version.activatedBy,
		activatedAt: version.activatedAt,
		effectiveFrom: version.effectiveFrom,
		cutoverAt: version.cutoverAt
	};
}

export function fetchSlaPolicyMock(): Promise<SlaPolicyActiveResponse> {
	const active = activeVersion();
	if (!active) {
		return Promise.reject(
			new ApiError(404, 'Nenhuma versão vigente.', 'sla_policy_no_active_version')
		);
	}
	return delay().then(() => ({
		...structuredClone(active),
		state: 'active' as const,
		activatedBy: active.activatedBy ?? 'seed',
		activatedAt: active.activatedAt ?? active.createdAt,
		effectiveFrom: active.effectiveFrom ?? active.createdAt.slice(0, 10),
		cutoverAt: active.cutoverAt ?? active.createdAt
	}));
}

export function listSlaPolicyVersionsMock(
	query: ListSlaPolicyVersionsQuery
): Promise<SlaPolicyVersionListResponse> {
	return delay().then(() => {
		const pageSize = query.pageSize && query.pageSize > 0 ? query.pageSize : DEFAULT_PAGE_SIZE;
		const filtered = query.state
			? versions.filter((version) => version.state === query.state)
			: versions;
		const ordered = [...filtered].reverse();
		const total = ordered.length;
		const totalPages = Math.max(Math.ceil(total / pageSize), 1);
		const page = Math.min(Math.max(query.page ?? 1, 1), totalPages);
		const start = (page - 1) * pageSize;

		return {
			data: ordered.slice(start, start + pageSize).map(summary),
			page,
			pageSize,
			total,
			totalPages
		};
	});
}

export function getSlaPolicyVersionMock(id: string): Promise<SlaPolicyVersionResponse> {
	const version = versions.find((item) => String(item.versionId) === id);
	if (!version) {
		return Promise.reject(
			new ApiError(404, 'Versão não encontrada.', 'sla_policy_version_not_found')
		);
	}
	return delay().then(() => structuredClone(version));
}

export function createSlaPolicyVersionMock(
	payload: CreateSlaPolicyVersionRequest
): Promise<SlaPolicyVersionResponse> {
	if (payload.justification.trim().length === 0) {
		return Promise.reject(new ApiError(400, 'Justificativa obrigatória.', 'validation_error'));
	}

	const versionId = nextVersionId;
	nextVersionId += 1;
	const now = new Date().toISOString();
	const version: SlaPolicyVersionResponse = {
		versionId,
		versionNumber: versionId,
		state: 'draft',
		justification: payload.justification.trim(),
		createdBy: 'mock-admin',
		createdAt: now,
		activatedBy: null,
		activatedAt: null,
		effectiveFrom: null,
		cutoverAt: null,
		stages: structuredClone(payload.stages),
		targets: structuredClone(payload.targets),
		development: structuredClone(payload.development),
		calendar: structuredClone(payload.calendar),
		consumptionTriggers: structuredClone(payload.consumptionTriggers)
	};

	versions = [version, ...versions];
	return delay().then(() => structuredClone(version));
}

export function activateSlaPolicyVersionMock(id: string): Promise<SlaPolicyActiveResponse> {
	const target = versions.find((version) => String(version.versionId) === id);
	if (!target) {
		return Promise.reject(
			new ApiError(404, 'Versão não encontrada.', 'sla_policy_version_not_found')
		);
	}
	if (target.state !== 'draft') {
		return Promise.reject(
			new ApiError(
				409,
				'Versão não pode ser ativada.',
				target.state === 'active'
					? 'sla_policy_version_already_active'
					: 'sla_policy_version_immutable'
			)
		);
	}

	const now = new Date().toISOString();
	const previousActive = activeVersion();
	versions = versions.map((version) => {
		if (version.versionId === target.versionId) {
			return {
				...version,
				state: 'active' as const,
				activatedBy: 'mock-admin',
				activatedAt: now,
				effectiveFrom: now.slice(0, 10),
				cutoverAt: now
			};
		}
		if (previousActive && version.versionId === previousActive.versionId) {
			return { ...version, state: 'superseded' as const, cutoverAt: now };
		}
		return version;
	});

	const activated = versions.find((version) => version.versionId === target.versionId) as
		SlaPolicyVersionResponse | undefined;
	if (!activated) {
		return Promise.reject(
			new ApiError(404, 'Versão não encontrada.', 'sla_policy_version_not_found')
		);
	}
	return delay().then(() => structuredClone(activated) as SlaPolicyActiveResponse);
}

export function __resetSlaPolicyMock(): void {
	versions = [factoryVersion(1, null)];
	nextVersionId = 2;
}

export function __setSlaPolicyState(state: SlaPolicyState): void {
	const version = versions[0];
	if (version && state !== 'superseded') {
		versions = [{ ...version, state }, ...versions.slice(1)];
	}
}
