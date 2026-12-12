import { apiClient } from './client';
import { MOCK_DOMAINS } from '$lib/mocks';
import type {
	CancelMappingAppointmentPayload,
	CreateMappingAppointmentPayload,
	MappingAppointmentsResponse,
	MappingPayload,
	MappingResponse,
	RescheduleMappingAppointmentPayload
} from '$lib/types/mapping';

const QUEUE_REQUESTS_PATH = '/queue/requests';

function appointmentsPath(protocol: string): string {
	return `${QUEUE_REQUESTS_PATH}/${encodeURIComponent(protocol)}/mapping/appointments`;
}

function appointmentPath(protocol: string, appointmentId: string): string {
	return `${appointmentsPath(protocol)}/${encodeURIComponent(appointmentId)}`;
}

// GET /queue/requests/{protocol}/mapping — estado vazio (campos `null` e
// `participants: []`) é resposta válida, não erro.
export async function getMapping(
	protocol: string,
	fetchImpl?: typeof fetch
): Promise<MappingResponse | null> {
	// DEV inline no ponto de chamada garante a eliminação do mock no build (DCE).
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.mapping) {
		const { getMappingMock } = await import('$lib/mocks/mapping.mock');
		return getMappingMock(protocol);
	}

	const encoded = encodeURIComponent(protocol);
	return apiClient<MappingResponse>(`${QUEUE_REQUESTS_PATH}/${encoded}/mapping`, {}, fetchImpl);
}

// PUT /queue/requests/{protocol}/mapping — o frontend envia somente conclusão
// (`completeMapping: true`; o backend valida, persiste e muda o status).
export async function saveMapping(
	protocol: string,
	payload: MappingPayload,
	fetchImpl?: typeof fetch
): Promise<MappingResponse> {
	// DEV inline no ponto de chamada garante a eliminação do mock no build (DCE).
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.mapping) {
		const { saveMappingMock } = await import('$lib/mocks/mapping.mock');
		return saveMappingMock(protocol, payload);
	}

	const encoded = encodeURIComponent(protocol);
	return apiClient<MappingResponse>(
		`${QUEUE_REQUESTS_PATH}/${encoded}/mapping`,
		{
			method: 'PUT',
			body: JSON.stringify(payload)
		},
		fetchImpl
	);
}

export async function getMappingAppointments(
	protocol: string,
	fetchImpl?: typeof fetch
): Promise<MappingAppointmentsResponse> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.mapping) {
		const { getMappingAppointmentsMock } = await import('$lib/mocks/mapping.mock');
		return getMappingAppointmentsMock(protocol);
	}

	return apiClient<MappingAppointmentsResponse>(appointmentsPath(protocol), {}, fetchImpl);
}

export async function createMappingAppointment(
	protocol: string,
	payload: CreateMappingAppointmentPayload,
	fetchImpl?: typeof fetch
): Promise<MappingResponse> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.mapping) {
		const { createMappingAppointmentMock } = await import('$lib/mocks/mapping.mock');
		return createMappingAppointmentMock(protocol, payload);
	}

	return apiClient<MappingResponse>(
		appointmentsPath(protocol),
		{
			method: 'POST',
			body: JSON.stringify(payload)
		},
		fetchImpl
	);
}

export async function confirmMappingAppointment(
	protocol: string,
	appointmentId: string,
	fetchImpl?: typeof fetch
): Promise<MappingResponse> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.mapping) {
		const { confirmMappingAppointmentMock } = await import('$lib/mocks/mapping.mock');
		return confirmMappingAppointmentMock(protocol, appointmentId);
	}

	return apiClient<MappingResponse>(
		appointmentPath(protocol, appointmentId) + '/confirm',
		{
			method: 'POST',
			body: JSON.stringify({})
		},
		fetchImpl
	);
}

export async function cancelMappingAppointment(
	protocol: string,
	appointmentId: string,
	payload: CancelMappingAppointmentPayload,
	fetchImpl?: typeof fetch
): Promise<MappingResponse> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.mapping) {
		const { cancelMappingAppointmentMock } = await import('$lib/mocks/mapping.mock');
		return cancelMappingAppointmentMock(protocol, appointmentId, payload);
	}

	return apiClient<MappingResponse>(
		appointmentPath(protocol, appointmentId) + '/cancel',
		{
			method: 'POST',
			body: JSON.stringify(payload)
		},
		fetchImpl
	);
}

export async function rescheduleMappingAppointment(
	protocol: string,
	appointmentId: string,
	payload: RescheduleMappingAppointmentPayload,
	fetchImpl?: typeof fetch
): Promise<MappingResponse> {
	if (import.meta.env.DEV && MOCK_DOMAINS && MOCK_DOMAINS.mapping) {
		const { rescheduleMappingAppointmentMock } = await import('$lib/mocks/mapping.mock');
		return rescheduleMappingAppointmentMock(protocol, appointmentId, payload);
	}

	return apiClient<MappingResponse>(
		appointmentPath(protocol, appointmentId) + '/reschedule',
		{
			method: 'POST',
			body: JSON.stringify(payload)
		},
		fetchImpl
	);
}
