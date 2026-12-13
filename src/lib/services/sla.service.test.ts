import { describe, expect, it, vi } from 'vitest';
import {
	buildSlaPausePayload,
	buildSlaResumePayload,
	getSlaState,
	pauseSla,
	resolveSlaError,
	resumeSla,
	validateSlaPauseDraft,
	validateSlaResumeNote
} from './sla.service';
import { ApiError } from '$lib/types/result';
import type { SlaPauseDraft, SlaPauseStateResponse } from '$lib/types/sla';

vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$env/dynamic/public', () => ({
	env: { PUBLIC_API_URL: 'http://localhost:3000' }
}));
vi.mock('$lib/utils/session-events', () => ({ notifyIfSessionExpired: vi.fn() }));

const PROTOCOL = 'MAAT-6N2W-8VBM';

const STATE: SlaPauseStateResponse = {
	protocol: PROTOCOL,
	isPaused: true,
	currentPause: {
		pauseId: 'pause-1',
		reason: 'third_party',
		justification: 'Aguardando retorno do fornecedor',
		dependencyDescription: 'Fornecedor precisa confirmar a entrega',
		supplierName: 'Fornecedor Exemplo',
		externalProtocol: 'EXT-123',
		statusAtPause: { statusId: 3, name: 'Mapeamento' },
		startedAt: '2026-12-05T13:00:00.000Z',
		createdBy: { userId: 101, displayName: 'Maria Silva' }
	},
	history: [
		{
			pauseId: 'pause-0',
			reason: 'requester',
			justification: 'Solicitante não respondeu',
			dependencyDescription: 'Aguardando resposta do solicitante',
			supplierName: null,
			externalProtocol: null,
			statusAtPause: { statusId: 2, name: 'Triagem' },
			startedAt: '2026-12-04T10:00:00.000Z',
			createdBy: { userId: 101, displayName: 'Maria Silva' },
			endedAt: '2026-12-04T11:00:00.000Z',
			durationMinutes: 60,
			endedBy: { userId: 102, displayName: 'João Souza' },
			resumeNote: 'Solicitante respondeu.'
		}
	],
	totalPausedMinutes: 45,
	calculatedAt: '2026-12-05T14:00:00.000Z'
};

function draft(overrides: Partial<SlaPauseDraft> = {}): SlaPauseDraft {
	return {
		reason: 'requester',
		justification: '  Aguardando retorno  ',
		dependencyDescription: '  Solicitante precisa responder  ',
		supplierName: '',
		externalProtocol: '',
		...overrides
	};
}

function jsonResponse(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});
}

function fetchMock(response: Response | (() => Response)): typeof fetch {
	return vi.fn(async () =>
		typeof response === 'function' ? response() : response
	) as typeof fetch;
}

describe('sla.service', () => {
	it('valida campos obrigatórios e fornecedor apenas para terceiro', () => {
		const empty = validateSlaPauseDraft(
			draft({ reason: '', justification: '', dependencyDescription: '' })
		);
		expect(empty).toMatchObject({
			reason: expect.any(String),
			justification: expect.any(String),
			dependencyDescription: expect.any(String)
		});

		const thirdParty = validateSlaPauseDraft(draft({ reason: 'third_party' }));
		expect(thirdParty['supplierName']).toContain('fornecedor');

		const requester = validateSlaPauseDraft(draft({ reason: 'requester' }));
		expect(requester['supplierName']).toBeUndefined();
	});

	it('normaliza o payload de pausa e omite campos opcionais vazios', () => {
		const requester = buildSlaPausePayload(
			draft({
				reason: 'requester',
				justification: '  Aguardando retorno  ',
				dependencyDescription: '  Solicitante precisa responder  ',
				supplierName: '  ignorado  ',
				externalProtocol: '  '
			})
		);

		expect(requester).toEqual({
			reason: 'requester',
			justification: 'Aguardando retorno',
			dependencyDescription: 'Solicitante precisa responder'
		});

		const thirdParty = buildSlaPausePayload(
			draft({
				reason: 'third_party',
				supplierName: '  Fornecedor Exemplo  ',
				externalProtocol: '  EXT-123  '
			})
		);

		expect(thirdParty).toEqual({
			reason: 'third_party',
			justification: 'Aguardando retorno',
			dependencyDescription: 'Solicitante precisa responder',
			supplierName: 'Fornecedor Exemplo',
			externalProtocol: 'EXT-123'
		});
	});

	it('normaliza a nota de retomada e valida seu limite', () => {
		expect(buildSlaResumePayload('   ')).toEqual({});
		expect(buildSlaResumePayload('  Dependência resolvida  ')).toEqual({
			resumeNote: 'Dependência resolvida'
		});
		expect(validateSlaResumeNote('x'.repeat(1000))).toBeNull();
		expect(validateSlaResumeNote('x'.repeat(1001))).toContain('1000');
	});

	it('mapeia os códigos de conflito sem retry automático', () => {
		const expected = [
			['sla_already_paused', 'já está pausado'],
			['sla_not_paused', 'não está pausado'],
			['sla_request_closed', 'encerrada'],
			['request_not_found', 'não encontrada']
		] as const;

		for (const [code, message] of expected) {
			const error = resolveSlaError(new ApiError(409, 'Erro', code), 'Falha');
			expect(error).toMatchObject({ status: 409, code, retryable: false });
			expect(error.message).toContain(message);
		}
	});

	it('carrega e valida o snapshot de SLA', async () => {
		const result = await getSlaState(PROTOCOL, fetchMock(jsonResponse(STATE)));

		expect(result).toEqual({ ok: true, data: STATE });

		const invalid = await getSlaState(
			PROTOCOL,
			fetchMock(jsonResponse({ protocol: PROTOCOL, isPaused: false }))
		);

		expect(invalid).toMatchObject({
			ok: false,
			error: { message: 'Dados de SLA inválidos recebidos do servidor.' }
		});
	});

	it('envia pausa e retomada com o payload normalizado', async () => {
		const pauseFetch = fetchMock(jsonResponse(STATE));
		const pause = await pauseSla(
			PROTOCOL,
			{
				reason: 'requester',
				justification: 'Aguardando retorno',
				dependencyDescription: 'Solicitante precisa responder'
			},
			pauseFetch
		);
		expect(pause).toEqual({ ok: true, data: STATE });
		expect(pauseFetch).toHaveBeenCalledWith(
			`http://localhost:3000/requests/${PROTOCOL}/sla/pause`,
			expect.objectContaining({
				method: 'POST',
				body: JSON.stringify({
					reason: 'requester',
					justification: 'Aguardando retorno',
					dependencyDescription: 'Solicitante precisa responder'
				})
			})
		);

		const resumeFetch = fetchMock(jsonResponse({ ...STATE, isPaused: false, currentPause: null }));
		const resume = await resumeSla(PROTOCOL, {}, resumeFetch);
		expect(resume.ok).toBe(true);
		expect(resumeFetch).toHaveBeenCalledWith(
			`http://localhost:3000/requests/${PROTOCOL}/sla/resume`,
			expect.objectContaining({ method: 'POST', body: '{}' })
		);
	});

	it('devolve o erro de conflito do backend ao pausar', async () => {
		const fetchImpl = fetchMock(
			jsonResponse({ message: 'SLA já pausado.', code: 'sla_already_paused' }, 409)
		);

		const result = await pauseSla(
			PROTOCOL,
			{
				reason: 'requester',
				justification: 'Aguardando retorno',
				dependencyDescription: 'Solicitante precisa responder'
			},
			fetchImpl
		);

		expect(result).toMatchObject({
			ok: false,
			error: {
				status: 409,
				code: 'sla_already_paused',
				retryable: false,
				message: 'O SLA desta solicitação já está pausado.'
			}
		});
	});
});
