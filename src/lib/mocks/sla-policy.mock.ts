import { ApiError } from '$lib/types/result';
import { DEFAULT_SLA_POLICY_VERSION } from '$lib/config/sla-policy.defaults';
import type { CreateSlaPolicyVersionRequest, SlaPolicyVersion } from '$lib/types/sla-policy';

let mockSlaPolicy: SlaPolicyVersion = structuredClone(DEFAULT_SLA_POLICY_VERSION);

const MOCK_LATENCY_MS = 400;

function nextId(): string {
	return `sla-${Date.now()}`;
}

export function fetchSlaPolicyMock(): Promise<SlaPolicyVersion> {
	return delay(MOCK_LATENCY_MS).then(() => structuredClone(mockSlaPolicy));
}

export function createSlaPolicyVersionMock(
	payload: CreateSlaPolicyVersionRequest
): Promise<SlaPolicyVersion> {
	if (!payload.justification?.trim()) {
		throw new ApiError(400, 'Justificativa é obrigatória.', 'validation_error');
	}

	const version: SlaPolicyVersion = {
		...structuredClone(mockSlaPolicy),
		id: nextId(),
		status: 'active',
		effectiveAt: new Date().toISOString(),
		cutoffAt: new Date().toISOString(),
		createdAt: new Date().toISOString(),
		createdBy: 'mock-admin',
		justification: payload.justification.trim(),
		slaEnabled: structuredClone(payload.slaEnabled),
		matrix: structuredClone(payload.matrix),
		development: structuredClone(payload.development)
	};

	mockSlaPolicy = version;
	return delay(MOCK_LATENCY_MS).then(() => structuredClone(mockSlaPolicy));
}

export function __resetSlaPolicyMock(): void {
	mockSlaPolicy = structuredClone(DEFAULT_SLA_POLICY_VERSION);
}

function delay(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}
