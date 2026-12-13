import { apiClient } from '$lib/api/client';
import { MOCK_DOMAINS } from '$lib/mocks';
import type {
	ActivateSlaPolicyVersionRequest,
	CreateSlaPolicyVersionRequest,
	ListSlaPolicyVersionsQuery,
	SlaPolicyActiveResponse,
	SlaPolicyVersionListResponse,
	SlaPolicyVersionResponse,
	SlaTimezoneListResponse
} from '$lib/types/sla-policy';

const SLA_POLICY_PATH = '/sla-policy';
const SLA_VERSIONS_PATH = '/sla-policy/versions';

function buildHistoryQuery(query: ListSlaPolicyVersionsQuery): string {
	const params = new URLSearchParams();

	if (query.state) params.set('state', query.state);
	if (query.page !== undefined) params.set('page', String(query.page));
	if (query.pageSize !== undefined) params.set('pageSize', String(query.pageSize));

	const queryString = params.toString();
	return queryString ? `${SLA_VERSIONS_PATH}?${queryString}` : SLA_VERSIONS_PATH;
}

export async function fetchSlaPolicy(fetchImpl?: typeof fetch): Promise<SlaPolicyActiveResponse> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.slaPolicy) {
		const { fetchSlaPolicyMock } = await import('$lib/mocks/sla-policy.mock');
		return fetchSlaPolicyMock();
	}

	return apiClient<SlaPolicyActiveResponse>(SLA_POLICY_PATH, {}, fetchImpl);
}

export async function fetchSlaTimezones(
	fetchImpl?: typeof fetch
): Promise<SlaTimezoneListResponse> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.slaPolicy) {
		const { fetchSlaTimezonesMock } = await import('$lib/mocks/sla-policy.mock');
		return fetchSlaTimezonesMock();
	}

	return apiClient<SlaTimezoneListResponse>(`${SLA_POLICY_PATH}/timezones`, {}, fetchImpl);
}

export async function listSlaPolicyVersions(
	query: ListSlaPolicyVersionsQuery,
	fetchImpl?: typeof fetch
): Promise<SlaPolicyVersionListResponse> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.slaPolicy) {
		const { listSlaPolicyVersionsMock } = await import('$lib/mocks/sla-policy.mock');
		return listSlaPolicyVersionsMock(query);
	}

	return apiClient<SlaPolicyVersionListResponse>(buildHistoryQuery(query), {}, fetchImpl);
}

export async function getSlaPolicyVersion(
	id: string,
	fetchImpl?: typeof fetch
): Promise<SlaPolicyVersionResponse> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.slaPolicy) {
		const { getSlaPolicyVersionMock } = await import('$lib/mocks/sla-policy.mock');
		return getSlaPolicyVersionMock(id);
	}

	return apiClient<SlaPolicyVersionResponse>(
		`${SLA_VERSIONS_PATH}/${encodeURIComponent(id)}`,
		{},
		fetchImpl
	);
}

export async function createSlaPolicyVersion(
	payload: CreateSlaPolicyVersionRequest,
	fetchImpl?: typeof fetch
): Promise<SlaPolicyVersionResponse> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.slaPolicy) {
		const { createSlaPolicyVersionMock } = await import('$lib/mocks/sla-policy.mock');
		return createSlaPolicyVersionMock(payload);
	}

	return apiClient<SlaPolicyVersionResponse>(
		SLA_VERSIONS_PATH,
		{ method: 'POST', body: JSON.stringify(payload) },
		fetchImpl
	);
}

export async function activateSlaPolicyVersion(
	id: string,
	justification?: string,
	fetchImpl?: typeof fetch
): Promise<SlaPolicyActiveResponse> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.slaPolicy) {
		const { activateSlaPolicyVersionMock } = await import('$lib/mocks/sla-policy.mock');
		return activateSlaPolicyVersionMock(id, justification);
	}

	// Corpo opcional (backend#344+): sem justificativa, nenhum body é enviado
	// e a auditoria usa a justificativa de criação da versão.
	const trimmed = justification?.trim();
	const payload: ActivateSlaPolicyVersionRequest | undefined = trimmed
		? { justification: trimmed }
		: undefined;
	return apiClient<SlaPolicyActiveResponse>(
		`${SLA_VERSIONS_PATH}/${encodeURIComponent(id)}/activate`,
		payload ? { method: 'POST', body: JSON.stringify(payload) } : { method: 'POST' },
		fetchImpl
	);
}
