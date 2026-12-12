import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '$lib/types/result';
import type { MappingDraft, MappingResponse } from '$lib/types/mapping';

const api = vi.hoisted(() => ({
	getMapping: vi.fn(),
	saveMapping: vi.fn(),
	getMappingAppointments: vi.fn(),
	createMappingAppointment: vi.fn(),
	confirmMappingAppointment: vi.fn(),
	cancelMappingAppointment: vi.fn(),
	rescheduleMappingAppointment: vi.fn()
}));

vi.mock('$lib/api/mapping.api', () => api);

import {
	buildCreateAppointmentPayload,
	buildRescheduleAppointmentPayload,
	cancelMappingAppointment,
	confirmMappingAppointment,
	createMappingAppointment,
	getMappingAppointments,
	rescheduleMappingAppointment,
	resolveMappingAppointmentError
} from '$lib/services/mapping-appointment.service';

function baseDraft(overrides: Partial<MappingDraft> = {}): MappingDraft {
	return {
		scheduledFor: '2027-01-20T10:30',
		durationMinutes: '60',
		modality: 'REMOTE',
		meetingLink: ' https://meet.exemplo.br/reuniao ',
		location: ' Sala 3 ',
		participants: [{ id: 'user-1', name: ' Maria Oliveira ', email: ' maria@exemplo.br ' }],
		notes: '  Levar checklist  ',
		...overrides
	};
}

function mappingResponse(overrides: Partial<MappingResponse> = {}): MappingResponse {
	return {
		protocol: 'MAAT-8K3P-9X2M',
		id: 'mapping-1',
		scheduledFor: '2027-01-20T13:30:00.000Z',
		durationMinutes: 60,
		modality: 'REMOTE',
		meetingLink: 'https://meet.exemplo.br/reuniao',
		location: null,
		participants: [],
		notes: null,
		mappingAssignee: null,
		targetStatus: 6,
		appointmentStatus: 'SCHEDULED',
		confirmedAt: null,
		cancelledAt: null,
		cancellationReason: null,
		rescheduledFromId: null,
		rescheduledAt: null,
		rescheduleReason: null,
		...overrides
	};
}

describe('agendamento de mapeamento — payloads', () => {
	it('monta o payload de criação normalizando campos opcionais', () => {
		const payload = buildCreateAppointmentPayload(baseDraft());

		expect(payload).toMatchObject({
			scheduledFor: new Date('2027-01-20T10:30').toISOString(),
			durationMinutes: 60,
			modality: 'REMOTE',
			meetingLink: 'https://meet.exemplo.br/reuniao',
			location: null,
			participants: [{ id: 'user-1', name: 'Maria Oliveira', email: 'maria@exemplo.br' }],
			notes: 'Levar checklist'
		});
	});

	it('não cria payload sem modalidade ou duração válida', () => {
		expect(buildCreateAppointmentPayload(baseDraft({ modality: '' }))).toBeNull();
		expect(buildCreateAppointmentPayload(baseDraft({ durationMinutes: '' }))).toBeNull();
	});

	it('inclui motivo do reagendamento apenas quando informado', () => {
		expect(buildRescheduleAppointmentPayload('2027-02-10T09:00', '  ')).toEqual({
			scheduledFor: new Date('2027-02-10T09:00').toISOString()
		});
		expect(buildRescheduleAppointmentPayload('2027-02-10T09:00', ' Conflito de agenda ')).toEqual({
			scheduledFor: new Date('2027-02-10T09:00').toISOString(),
			reason: 'Conflito de agenda'
		});
	});

	it('rejeita data inválida no reagendamento', () => {
		expect(buildRescheduleAppointmentPayload('', '')).toBeNull();
		expect(buildRescheduleAppointmentPayload('data-invalida', '')).toBeNull();
	});
});

describe('agendamento de mapeamento — erros', () => {
	it('orienta reagendar quando já existe agendamento vigente', () => {
		const error = resolveMappingAppointmentError(
			new ApiError(409, 'Active appointment', 'MAPPING_APPOINTMENT_ACTIVE')
		);

		expect(error).toEqual({
			status: 409,
			message: 'Já existe um agendamento vigente. Use a opção de reagendar.'
		});
	});

	it('traduz 409 genérico sem expor a mensagem interna', () => {
		const error = resolveMappingAppointmentError(
			new ApiError(409, 'constraint mapping_appointments_active_idx')
		);

		expect(error.message).toBe(
			'O agendamento foi alterado por outra pessoa. Recarregue e tente novamente.'
		);
		expect(error.message).not.toContain('constraint');
	});

	it('trata 422 usando a mensagem de validação do backend', () => {
		const error = resolveMappingAppointmentError(
			new ApiError(422, 'Informe o motivo do cancelamento.')
		);

		expect(error).toEqual({ status: 422, message: 'Informe o motivo do cancelamento.' });
	});
});

describe('agendamento de mapeamento — service', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('carrega a lista de agendamentos', async () => {
		api.getMappingAppointments.mockResolvedValue({ protocol: 'X', appointments: [], history: [] });

		const result = await getMappingAppointments('X');

		expect(api.getMappingAppointments).toHaveBeenCalledWith('X', undefined);
		expect(result).toEqual({ ok: true, data: { protocol: 'X', appointments: [], history: [] } });
	});

	it('cria agendamento e devolve o mapeamento atualizado', async () => {
		const response = mappingResponse();
		api.createMappingAppointment.mockResolvedValue(response);

		const result = await createMappingAppointment('X', {
			scheduledFor: response.scheduledFor as string,
			durationMinutes: 60,
			modality: 'REMOTE',
			meetingLink: response.meetingLink,
			location: null,
			participants: [],
			notes: null
		});

		expect(result).toEqual({ ok: true, data: response });
	});

	it('confirma, cancela e reagenda pelo serviço', async () => {
		const response = mappingResponse();
		api.confirmMappingAppointment.mockResolvedValue(response);
		api.cancelMappingAppointment.mockResolvedValue(response);
		api.rescheduleMappingAppointment.mockResolvedValue(response);

		const confirmed = await confirmMappingAppointment('X', 'appointment-1');
		const cancelled = await cancelMappingAppointment('X', 'appointment-1', { reason: 'Motivo' });
		const rescheduled = await rescheduleMappingAppointment('X', 'appointment-1', {
			scheduledFor: '2027-02-10T09:00:00.000Z'
		});

		expect(confirmed.ok).toBe(true);
		expect(cancelled.ok).toBe(true);
		expect(rescheduled.ok).toBe(true);
		expect(api.cancelMappingAppointment).toHaveBeenCalledWith(
			'X',
			'appointment-1',
			{ reason: 'Motivo' },
			undefined
		);
	});
});
