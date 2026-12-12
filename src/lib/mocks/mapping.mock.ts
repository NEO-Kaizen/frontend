import { ApiError } from '$lib/types/result';
import {
	MAPPING_SCHEDULED_STATUS_ID,
	isActiveAppointment,
	type CancelMappingAppointmentPayload,
	type CreateMappingAppointmentPayload,
	type MappingAppointment,
	type MappingAppointmentHistoryEntry,
	type MappingAppointmentsResponse,
	type MappingParticipant,
	type MappingPayload,
	type MappingResponse,
	type RescheduleMappingAppointmentPayload
} from '$lib/types/mapping';

// Mock isolado do contrato de mapeamento e do ciclo de agendamento (RF06).
// Ponto único a ser substituído pelo backend — nenhum componente conhece este
// arquivo, apenas api/ e service/.
//
// Dados 100% fictícios, seguindo o padrão de `$lib/mocks/requests.mock.ts`.
const MOCK_LATENCY_MS = 500;
const MOCK_ACTOR = { id: '9', name: 'Júlia Reis' };

function delay(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

function toIsoSeconds(date: Date): string {
	return date.toISOString().replace(/\.\d+Z$/, 'Z');
}

const seedAssignee = {
	id: 'd3e2f1a0-b9c8-4d7e-8f6a-1b2c3d4e5f60',
	userId: '9',
	name: 'Júlia Reis',
	email: 'julia.reis@exemplo.br',
	jobTitle: 'Analista de Processos'
};

const seedParticipants: MappingParticipant[] = [
	{ id: 'mapping-seed-1', name: 'Maria Oliveira', email: 'maria.oliveira@maat.com.br' },
	{ id: 'mapping-seed-2', name: 'Fernando Alves', email: 'fernando.alves@maat.com.br' }
];

const seedAppointment: MappingAppointment = {
	id: 'b7e4d9c1-2a3f-4e8b-9c6d-5f1a2b3c4d5e',
	status: 'SCHEDULED',
	scheduledFor: '2027-01-20T13:30:00Z',
	durationMinutes: 60,
	modality: 'REMOTE',
	meetingLink: 'https://meet.exemplo.br/mapeamento-8k3p-9x2m',
	location: null,
	participants: seedParticipants,
	notes: null,
	mappingAssignee: seedAssignee,
	confirmedAt: null,
	cancelledAt: null,
	cancellationReason: null,
	rescheduledFromId: null,
	rescheduledAt: null,
	rescheduleReason: null,
	createdAt: '2026-12-01T12:00:00Z',
	updatedAt: '2026-12-01T12:00:00Z'
};

const seedHistory: MappingAppointmentHistoryEntry[] = [
	{
		id: 'appointment-event-seed-1',
		appointmentId: seedAppointment.id,
		action: 'CREATED',
		scheduledFor: seedAppointment.scheduledFor,
		reason: null,
		actor: MOCK_ACTOR,
		occurredAt: '2026-12-01T12:00:00Z'
	}
];

const mappingStore = new Map<string, MappingResponse>([
	[
		'MAAT-8K3P-9X2M',
		{
			protocol: 'MAAT-8K3P-9X2M',
			id: seedAppointment.id,
			scheduledFor: seedAppointment.scheduledFor,
			durationMinutes: 60,
			modality: 'REMOTE',
			meetingLink: 'https://meet.exemplo.br/mapeamento-8k3p-9x2m',
			location: null,
			participants: seedParticipants,
			notes: null,
			mappingAssignee: seedAssignee,
			targetStatus: MAPPING_SCHEDULED_STATUS_ID,
			appointmentStatus: 'SCHEDULED',
			confirmedAt: null,
			cancelledAt: null,
			cancellationReason: null,
			rescheduledFromId: null,
			rescheduledAt: null,
			rescheduleReason: null
		}
	],
	[
		'MAAT-6N2W-8VBM',
		{
			protocol: 'MAAT-6N2W-8VBM',
			id: null,
			scheduledFor: null,
			durationMinutes: null,
			modality: null,
			meetingLink: null,
			location: null,
			participants: [],
			notes: null,
			mappingAssignee: null,
			targetStatus: null,
			appointmentStatus: null,
			confirmedAt: null,
			cancelledAt: null,
			cancellationReason: null,
			rescheduledFromId: null,
			rescheduledAt: null,
			rescheduleReason: null
		}
	]
]);

const appointmentStore = new Map<string, MappingAppointment[]>([
	['MAAT-8K3P-9X2M', [seedAppointment]]
]);

const historyStore = new Map<string, MappingAppointmentHistoryEntry[]>([
	['MAAT-8K3P-9X2M', seedHistory]
]);

function normalizeProtocol(protocol: string): string {
	return protocol.trim().toUpperCase();
}

function appointmentsFor(protocol: string): MappingAppointment[] {
	return appointmentStore.get(protocol) ?? [];
}

function historyFor(protocol: string): MappingAppointmentHistoryEntry[] {
	return historyStore.get(protocol) ?? [];
}

function findAppointment(protocol: string, appointmentId: string): MappingAppointment | null {
	return appointmentsFor(protocol).find((appointment) => appointment.id === appointmentId) ?? null;
}

function replaceAppointment(protocol: string, next: MappingAppointment): void {
	appointmentStore.set(
		protocol,
		appointmentsFor(protocol).map((appointment) =>
			appointment.id === next.id ? next : appointment
		)
	);
}

function appendHistory(protocol: string, entry: MappingAppointmentHistoryEntry): void {
	historyStore.set(protocol, [...historyFor(protocol), entry]);
}

function toMappingResponse(protocol: string, appointment: MappingAppointment): MappingResponse {
	return {
		protocol,
		id: appointment.id,
		scheduledFor: appointment.scheduledFor,
		durationMinutes: appointment.durationMinutes,
		modality: appointment.modality,
		meetingLink: appointment.meetingLink,
		location: appointment.location,
		participants: appointment.participants,
		notes: appointment.notes,
		mappingAssignee: appointment.mappingAssignee,
		targetStatus: MAPPING_SCHEDULED_STATUS_ID,
		appointmentStatus: appointment.status,
		confirmedAt: appointment.confirmedAt,
		cancelledAt: appointment.cancelledAt,
		cancellationReason: appointment.cancellationReason,
		rescheduledFromId: appointment.rescheduledFromId,
		rescheduledAt: appointment.rescheduledAt,
		rescheduleReason: appointment.rescheduleReason
	};
}

function normalizeParticipants(participants: MappingParticipant[]): MappingParticipant[] {
	return participants.map((participant) => ({
		id: participant.id ?? null,
		name: participant.name.trim(),
		email: participant.email.trim()
	}));
}

function validateMeeting(
	meeting: Pick<MappingAppointment, 'modality' | 'meetingLink' | 'location'>
): void {
	if (meeting.modality === 'REMOTE' && !meeting.meetingLink) {
		throw new ApiError(422, 'Informe o link da videoconferência para reunião remota.');
	}
	if (meeting.modality === 'IN_PERSON' && !meeting.location) {
		throw new ApiError(422, 'Informe a sala ou o local para reunião presencial.');
	}
}

function activeAppointmentFor(protocol: string): MappingAppointment | null {
	return appointmentsFor(protocol).find((appointment) => isActiveAppointment(appointment)) ?? null;
}

function createAppointment(
	protocol: string,
	mappingId: string,
	payload: CreateMappingAppointmentPayload,
	rescheduledFromId: string | null = null
): MappingAppointment {
	const now = toIsoSeconds(new Date());
	const appointment: MappingAppointment = {
		id: mappingId,
		status: 'SCHEDULED',
		scheduledFor: payload.scheduledFor,
		durationMinutes: payload.durationMinutes,
		modality: payload.modality,
		meetingLink: payload.meetingLink ?? null,
		location: payload.location ?? null,
		participants: normalizeParticipants(payload.participants ?? []),
		notes: payload.notes ?? null,
		mappingAssignee: mappingStore.get(protocol)?.mappingAssignee ?? null,
		confirmedAt: null,
		cancelledAt: null,
		cancellationReason: null,
		rescheduledFromId,
		rescheduledAt: null,
		rescheduleReason: null,
		createdAt: now,
		updatedAt: now
	};

	validateMeeting(appointment);
	appointmentStore.set(protocol, [appointment, ...appointmentsFor(protocol)]);
	appendHistory(protocol, {
		id: crypto.randomUUID(),
		appointmentId: appointment.id,
		action: 'CREATED',
		scheduledFor: appointment.scheduledFor,
		reason: null,
		actor: MOCK_ACTOR,
		occurredAt: now
	});
	const response = toMappingResponse(protocol, appointment);
	mappingStore.set(protocol, response);
	return appointment;
}

// Protocolo sem agendamento retorna `null` (estado vazio, não erro) para que
// o formulário parta do `meeting` do contrato interno como fallback.
export function getMappingMock(protocol: string): Promise<MappingResponse | null> {
	const found = mappingStore.get(normalizeProtocol(protocol));
	return delay(MOCK_LATENCY_MS).then(() => (found ? structuredClone(found) : null));
}

export function getMappingAppointmentsMock(protocol: string): Promise<MappingAppointmentsResponse> {
	const normalized = normalizeProtocol(protocol);
	const response: MappingAppointmentsResponse = {
		protocol: normalized,
		appointments: structuredClone(appointmentsFor(normalized)),
		history: structuredClone(historyFor(normalized))
	};
	return delay(MOCK_LATENCY_MS).then(() => response);
}

export function createMappingAppointmentMock(
	protocol: string,
	payload: CreateMappingAppointmentPayload
): Promise<MappingResponse> {
	const normalized = normalizeProtocol(protocol);
	if (!normalized) {
		return Promise.reject(new ApiError(404, 'Solicitação não encontrada.'));
	}
	if (activeAppointmentFor(normalized)) {
		return Promise.reject(
			new ApiError(409, 'Já existe um agendamento vigente.', 'MAPPING_APPOINTMENT_ACTIVE')
		);
	}
	if (!payload.scheduledFor) {
		return Promise.reject(new ApiError(422, 'Informe a data e o horário da reunião.'));
	}

	const previous = mappingStore.get(normalized);
	const previousHasAppointment = previous?.appointmentStatus != null;
	const mappingId = previous?.id && !previousHasAppointment ? previous.id : crypto.randomUUID();
	const appointment = createAppointment(normalized, mappingId, payload);
	return delay(MOCK_LATENCY_MS).then(() =>
		structuredClone(toMappingResponse(normalized, appointment))
	);
}

export function confirmMappingAppointmentMock(
	protocol: string,
	appointmentId: string
): Promise<MappingResponse> {
	const normalized = normalizeProtocol(protocol);
	const appointment = findAppointment(normalized, appointmentId);
	if (!appointment) {
		return Promise.reject(
			new ApiError(404, 'Agendamento não encontrado.', 'MAPPING_APPOINTMENT_NOT_FOUND')
		);
	}
	if (appointment.status === 'CONFIRMED') {
		return delay(MOCK_LATENCY_MS).then(() =>
			structuredClone(toMappingResponse(normalized, appointment))
		);
	}
	if (appointment.status !== 'SCHEDULED') {
		return Promise.reject(
			new ApiError(
				409,
				'Somente um agendamento pendente de confirmação pode ser confirmado.',
				'MAPPING_APPOINTMENT_STATE'
			)
		);
	}

	const now = toIsoSeconds(new Date());
	const confirmed: MappingAppointment = {
		...appointment,
		status: 'CONFIRMED',
		confirmedAt: now,
		updatedAt: now
	};
	replaceAppointment(normalized, confirmed);
	appendHistory(normalized, {
		id: crypto.randomUUID(),
		appointmentId: confirmed.id,
		action: 'CONFIRMED',
		scheduledFor: confirmed.scheduledFor,
		reason: null,
		actor: MOCK_ACTOR,
		occurredAt: now
	});
	const response = toMappingResponse(normalized, confirmed);
	mappingStore.set(normalized, response);
	return delay(MOCK_LATENCY_MS).then(() => structuredClone(response));
}

export function cancelMappingAppointmentMock(
	protocol: string,
	appointmentId: string,
	payload: CancelMappingAppointmentPayload
): Promise<MappingResponse> {
	const normalized = normalizeProtocol(protocol);
	const reason = payload.reason.trim();
	if (!reason) {
		return Promise.reject(new ApiError(422, 'Informe o motivo do cancelamento.'));
	}

	const appointment = findAppointment(normalized, appointmentId);
	if (!appointment) {
		return Promise.reject(
			new ApiError(404, 'Agendamento não encontrado.', 'MAPPING_APPOINTMENT_NOT_FOUND')
		);
	}
	if (!isActiveAppointment(appointment)) {
		return Promise.reject(
			new ApiError(
				409,
				'Somente um agendamento vigente pode ser cancelado.',
				'MAPPING_APPOINTMENT_STATE'
			)
		);
	}

	const now = toIsoSeconds(new Date());
	const cancelled: MappingAppointment = {
		...appointment,
		status: 'CANCELLED',
		cancelledAt: now,
		cancellationReason: reason,
		updatedAt: now
	};
	replaceAppointment(normalized, cancelled);
	appendHistory(normalized, {
		id: crypto.randomUUID(),
		appointmentId: cancelled.id,
		action: 'CANCELLED',
		scheduledFor: cancelled.scheduledFor,
		reason,
		actor: MOCK_ACTOR,
		occurredAt: now
	});
	const response = toMappingResponse(normalized, cancelled);
	mappingStore.set(normalized, response);
	return delay(MOCK_LATENCY_MS).then(() => structuredClone(response));
}

export function rescheduleMappingAppointmentMock(
	protocol: string,
	appointmentId: string,
	payload: RescheduleMappingAppointmentPayload
): Promise<MappingResponse> {
	const normalized = normalizeProtocol(protocol);
	if (!payload.scheduledFor || Number.isNaN(new Date(payload.scheduledFor).getTime())) {
		return Promise.reject(new ApiError(422, 'Informe a nova data e o horário da reunião.'));
	}

	const appointment = findAppointment(normalized, appointmentId);
	if (!appointment) {
		return Promise.reject(
			new ApiError(404, 'Agendamento não encontrado.', 'MAPPING_APPOINTMENT_NOT_FOUND')
		);
	}
	if (!isActiveAppointment(appointment)) {
		return Promise.reject(
			new ApiError(
				409,
				'Somente um agendamento vigente pode ser reagendado.',
				'MAPPING_APPOINTMENT_STATE'
			)
		);
	}

	const now = toIsoSeconds(new Date());
	const reason = payload.reason?.trim() ? payload.reason.trim() : null;
	const previous: MappingAppointment = {
		...appointment,
		status: 'RESCHEDULED',
		rescheduledAt: now,
		rescheduleReason: reason,
		updatedAt: now
	};
	replaceAppointment(normalized, previous);
	appendHistory(normalized, {
		id: crypto.randomUUID(),
		appointmentId: previous.id,
		action: 'RESCHEDULED',
		scheduledFor: previous.scheduledFor,
		reason,
		actor: MOCK_ACTOR,
		occurredAt: now
	});

	const created: MappingAppointment = {
		...appointment,
		id: crypto.randomUUID(),
		status: 'SCHEDULED',
		scheduledFor: payload.scheduledFor,
		rescheduledFromId: appointment.id,
		confirmedAt: null,
		cancelledAt: null,
		cancellationReason: null,
		rescheduledAt: null,
		rescheduleReason: null,
		createdAt: now,
		updatedAt: now
	};
	appointmentStore.set(normalized, [created, ...appointmentsFor(normalized)]);
	appendHistory(normalized, {
		id: crypto.randomUUID(),
		appointmentId: created.id,
		action: 'CREATED',
		scheduledFor: created.scheduledFor,
		reason: null,
		actor: MOCK_ACTOR,
		occurredAt: now
	});
	const response = toMappingResponse(normalized, created);
	mappingStore.set(normalized, response);
	return delay(MOCK_LATENCY_MS).then(() => structuredClone(response));
}

// PUT legado: persiste os dados e, quando conclui no Status 6, mantém o ciclo
// do agendamento coerente (inclusive reagendamento implícito).
export function saveMappingMock(
	protocol: string,
	payload: MappingPayload
): Promise<MappingResponse> {
	const normalized = normalizeProtocol(protocol);
	if (!normalized) {
		return Promise.reject(new ApiError(404, 'Solicitação não encontrada.'));
	}
	if (
		payload.completeMapping &&
		(payload.targetStatus === null || payload.targetStatus === undefined)
	) {
		return Promise.reject(new ApiError(422, 'Selecione o status de destino do mapeamento.'));
	}

	const previous = mappingStore.get(normalized);
	const targetStatus = payload.targetStatus ?? previous?.targetStatus ?? null;
	const isScheduling = payload.completeMapping && targetStatus === MAPPING_SCHEDULED_STATUS_ID;
	const active = activeAppointmentFor(normalized);
	const previousHasAppointment = previous?.appointmentStatus != null;
	let mappingId = previous?.id ?? crypto.randomUUID();
	if (isScheduling && previousHasAppointment) {
		mappingId = crypto.randomUUID();
	}

	if (isScheduling) {
		if (active) {
			const now = toIsoSeconds(new Date());
			const rescheduled: MappingAppointment = {
				...active,
				status: 'RESCHEDULED',
				rescheduledAt: now,
				updatedAt: now
			};
			replaceAppointment(normalized, rescheduled);
			appendHistory(normalized, {
				id: crypto.randomUUID(),
				appointmentId: rescheduled.id,
				action: 'RESCHEDULED',
				scheduledFor: rescheduled.scheduledFor,
				reason: null,
				actor: MOCK_ACTOR,
				occurredAt: now
			});
		}

		const appointmentPayload: CreateMappingAppointmentPayload = {
			scheduledFor: payload.scheduledFor ?? '',
			durationMinutes: payload.durationMinutes ?? 0,
			modality: payload.modality ?? 'REMOTE',
			meetingLink: payload.meetingLink,
			location: payload.location,
			participants: payload.participants,
			notes: payload.notes
		};
		const appointment = createAppointment(
			normalized,
			mappingId,
			appointmentPayload,
			active?.id ?? null
		);
		return delay(MOCK_LATENCY_MS).then(() =>
			structuredClone(toMappingResponse(normalized, appointment))
		);
	}

	const participants: MappingParticipant[] = normalizeParticipants(payload.participants);
	const detail: MappingResponse = {
		protocol: normalized,
		id: mappingId,
		scheduledFor: payload.scheduledFor,
		durationMinutes: payload.durationMinutes,
		modality: payload.modality,
		meetingLink: payload.meetingLink,
		location: payload.location,
		participants,
		notes: payload.notes,
		mappingAssignee: previous?.mappingAssignee ?? null,
		mappingAssigneeId: payload.mappingAssigneeId ?? previous?.mappingAssigneeId ?? null,
		targetStatus,
		justification: payload.justification ?? null,
		lastTechnicalMessage: payload.lastTechnicalMessage ?? null,
		appointmentStatus: previous?.appointmentStatus ?? null,
		confirmedAt: previous?.confirmedAt ?? null,
		cancelledAt: previous?.cancelledAt ?? null,
		cancellationReason: previous?.cancellationReason ?? null,
		rescheduledFromId: previous?.rescheduledFromId ?? null,
		rescheduledAt: previous?.rescheduledAt ?? null,
		rescheduleReason: previous?.rescheduleReason ?? null
	};
	mappingStore.set(normalized, detail);
	return delay(MOCK_LATENCY_MS).then(() => structuredClone(detail));
}
