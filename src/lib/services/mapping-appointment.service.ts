import {
	cancelMappingAppointment as cancelMappingAppointmentApi,
	confirmMappingAppointment as confirmMappingAppointmentApi,
	createMappingAppointment as createMappingAppointmentApi,
	getMappingAppointments as getMappingAppointmentsApi,
	rescheduleMappingAppointment as rescheduleMappingAppointmentApi
} from '$lib/api/mapping.api';
import {
	datetimeLocalToIso,
	emptyToNull,
	normalizeParticipants,
	type MappingResult,
	type MappingServiceError
} from '$lib/services/mapping.service';
import type {
	CancelMappingAppointmentPayload,
	CreateMappingAppointmentPayload,
	MappingAppointmentsResponse,
	MappingDraft,
	MappingResponse,
	RescheduleMappingAppointmentPayload
} from '$lib/types/mapping';
import { ApiError } from '$lib/types/result';
import { parseNumber } from '$lib/utils/validations';

export function resolveMappingAppointmentError(error: ApiError): MappingServiceError {
	if (error.status === 409 && error.code === 'MAPPING_APPOINTMENT_ACTIVE') {
		return {
			status: error.status,
			message: 'Já existe um agendamento vigente. Use a opção de reagendar.'
		};
	}

	switch (error.status) {
		case 400:
			return { status: error.status, message: 'Dados inválidos. Revise os campos do agendamento.' };
		case 403:
			return {
				status: error.status,
				message: 'Você não tem permissão para alterar o agendamento.'
			};
		case 404:
			return {
				status: error.status,
				message: 'Agendamento não encontrado. Recarregue a página e tente novamente.'
			};
		case 409:
			return {
				status: error.status,
				message: 'O agendamento foi alterado por outra pessoa. Recarregue e tente novamente.'
			};
		case 422:
			return {
				status: error.status,
				message: error.message || 'Revise os campos do agendamento.'
			};
		case 500:
			return {
				status: error.status,
				message: 'Erro interno. Tente novamente mais tarde.'
			};
		default:
			return { status: error.status, message: error.message };
	}
}

export function buildCreateAppointmentPayload(
	draft: MappingDraft
): CreateMappingAppointmentPayload | null {
	const scheduledFor = datetimeLocalToIso(draft.scheduledFor);
	const durationMinutes = parseNumber((draft.durationMinutes ?? '').trim());
	const modality = draft.modality === '' ? null : draft.modality;

	if (!scheduledFor || durationMinutes === null || !modality) {
		return null;
	}

	return {
		scheduledFor,
		durationMinutes,
		modality,
		meetingLink: modality === 'REMOTE' ? emptyToNull(draft.meetingLink) : null,
		location: modality === 'IN_PERSON' ? emptyToNull(draft.location) : null,
		participants: normalizeParticipants(draft.participants),
		notes: emptyToNull(draft.notes)
	};
}

export function buildRescheduleAppointmentPayload(
	scheduledFor: string,
	reason: string
): RescheduleMappingAppointmentPayload | null {
	const iso = datetimeLocalToIso(scheduledFor);
	if (!iso) return null;

	const trimmedReason = reason.trim();
	return {
		scheduledFor: iso,
		...(trimmedReason ? { reason: trimmedReason } : {})
	};
}

export async function getMappingAppointments(
	protocol: string,
	fetchImpl?: typeof fetch
): Promise<MappingResult<MappingAppointmentsResponse>> {
	try {
		const data = await getMappingAppointmentsApi(protocol, fetchImpl);
		return { ok: true, data };
	} catch (error) {
		if (error instanceof ApiError) {
			return { ok: false, error: resolveMappingAppointmentError(error) };
		}
		return { ok: false, error: { message: 'Não foi possível carregar os agendamentos.' } };
	}
}

export async function createMappingAppointment(
	protocol: string,
	payload: CreateMappingAppointmentPayload,
	fetchImpl?: typeof fetch
): Promise<MappingResult<MappingResponse>> {
	try {
		const data = await createMappingAppointmentApi(protocol, payload, fetchImpl);
		return { ok: true, data };
	} catch (error) {
		if (error instanceof ApiError) {
			return { ok: false, error: resolveMappingAppointmentError(error) };
		}
		return { ok: false, error: { message: 'Não foi possível criar o agendamento.' } };
	}
}

export async function confirmMappingAppointment(
	protocol: string,
	appointmentId: string,
	fetchImpl?: typeof fetch
): Promise<MappingResult<MappingResponse>> {
	try {
		const data = await confirmMappingAppointmentApi(protocol, appointmentId, fetchImpl);
		return { ok: true, data };
	} catch (error) {
		if (error instanceof ApiError) {
			return { ok: false, error: resolveMappingAppointmentError(error) };
		}
		return { ok: false, error: { message: 'Não foi possível confirmar o agendamento.' } };
	}
}

export async function cancelMappingAppointment(
	protocol: string,
	appointmentId: string,
	payload: CancelMappingAppointmentPayload,
	fetchImpl?: typeof fetch
): Promise<MappingResult<MappingResponse>> {
	try {
		const data = await cancelMappingAppointmentApi(protocol, appointmentId, payload, fetchImpl);
		return { ok: true, data };
	} catch (error) {
		if (error instanceof ApiError) {
			return { ok: false, error: resolveMappingAppointmentError(error) };
		}
		return { ok: false, error: { message: 'Não foi possível cancelar o agendamento.' } };
	}
}

export async function rescheduleMappingAppointment(
	protocol: string,
	appointmentId: string,
	payload: RescheduleMappingAppointmentPayload,
	fetchImpl?: typeof fetch
): Promise<MappingResult<MappingResponse>> {
	try {
		const data = await rescheduleMappingAppointmentApi(protocol, appointmentId, payload, fetchImpl);
		return { ok: true, data };
	} catch (error) {
		if (error instanceof ApiError) {
			return { ok: false, error: resolveMappingAppointmentError(error) };
		}
		return { ok: false, error: { message: 'Não foi possível reagendar a reunião.' } };
	}
}
