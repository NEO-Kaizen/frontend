import { apiClient } from '$lib/api/client';
import { MOCK_DOMAINS } from '$lib/mocks';
import type { CreateSlaPolicyVersionRequest, SlaPolicyVersion } from '$lib/types/sla-policy';

const SLA_POLICY_PATH = '/sla-policy';

export async function fetchSlaPolicy(fetchImpl?: typeof fetch): Promise<SlaPolicyVersion> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.slaPolicy) {
		const { fetchSlaPolicyMock } = await import('$lib/mocks/sla-policy.mock');
		return fetchSlaPolicyMock();
	}

	return apiClient<SlaPolicyVersion>(SLA_POLICY_PATH, {}, fetchImpl);
}

export async function createSlaPolicyVersion(
	payload: CreateSlaPolicyVersionRequest
): Promise<SlaPolicyVersion> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.slaPolicy) {
		const { createSlaPolicyVersionMock } = await import('$lib/mocks/sla-policy.mock');
		return createSlaPolicyVersionMock(payload);
	}

	return apiClient<SlaPolicyVersion>(`${SLA_POLICY_PATH}/versions`, {
		method: 'POST',
		body: JSON.stringify(payload)
	});
}
