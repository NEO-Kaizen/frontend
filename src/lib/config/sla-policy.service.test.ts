import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '$lib/types/result';
import {
	loadSlaPolicyStrict,
	saveSlaPolicyVersion,
	validateSlaPolicyDraft
} from './sla-policy.service';
import { toSlaPolicyDraft, DEFAULT_SLA_POLICY_VERSION } from './sla-policy.defaults';

const mocks = vi.hoisted(() => ({
	fetchSlaPolicy: vi.fn(),
	createSlaPolicyVersion: vi.fn()
}));

vi.mock('$lib/api/sla-policy.api', () => mocks);

describe('sla-policy.service', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('carrega versão válida', async () => {
		mocks.fetchSlaPolicy.mockResolvedValue(structuredClone(DEFAULT_SLA_POLICY_VERSION));
		const result = await loadSlaPolicyStrict();
		expect(result.ok).toBe(true);
		if (result.ok) expect(result.data.calendar.timezone).toBe('America/Sao_Paulo');
	});

	it('mapeia 403 para mensagem amigável', async () => {
		mocks.fetchSlaPolicy.mockRejectedValue(new ApiError(403, 'Forbidden', 'forbidden'));
		const result = await loadSlaPolicyStrict();
		expect(result).toEqual({
			ok: false,
			error: {
				status: 403,
				code: 'forbidden',
				message: 'Você não tem permissão para visualizar a política de SLA.'
			}
		});
	});

	it('mapeia 404 sla_policy_no_active_version para estado amigável', async () => {
		mocks.fetchSlaPolicy.mockRejectedValue(
			new ApiError(404, 'Not found', 'sla_policy_no_active_version')
		);
		const result = await loadSlaPolicyStrict();
		expect(result).toEqual({
			ok: false,
			error: {
				status: 404,
				code: 'sla_policy_no_active_version',
				message: 'Nenhuma versão vigente da política de SLA foi encontrada.'
			}
		});
	});

	it('bloqueia payload sem justificativa', async () => {
		const draft = toSlaPolicyDraft(structuredClone(DEFAULT_SLA_POLICY_VERSION));
		draft.justification = '   ';
		const result = await saveSlaPolicyVersion(draft);
		expect(result.ok).toBe(false);
		expect(mocks.createSlaPolicyVersion).not.toHaveBeenCalled();
	});

	it('bloqueia min/default/max inválidos', () => {
		const draft = toSlaPolicyDraft(structuredClone(DEFAULT_SLA_POLICY_VERSION));
		draft.development = { minHours: 10, defaultHours: 8, maxHours: 160 };
		const v = validateSlaPolicyDraft(draft);
		expect(v.valid).toBe(false);
	});

	it('bloqueia etapa desabilitada com meta ativa', () => {
		const draft = toSlaPolicyDraft(structuredClone(DEFAULT_SLA_POLICY_VERSION));
		draft.justification = 'Ajuste';
		draft.slaEnabled.triage = false;
		draft.matrix.triage = { low: 0, medium: 0, high: 0, critical: 0 };
		const ok = validateSlaPolicyDraft(draft);
		expect(ok.valid).toBe(true);

		draft.matrix.triage.low = 8;
		const bad = validateSlaPolicyDraft(draft);
		expect(bad.valid).toBe(false);
	});

	it('envia payload atômico quando válido', async () => {
		const draft = toSlaPolicyDraft(structuredClone(DEFAULT_SLA_POLICY_VERSION));
		draft.justification = 'Ajuste de capacidade';
		mocks.createSlaPolicyVersion.mockResolvedValue({
			...structuredClone(DEFAULT_SLA_POLICY_VERSION),
			justification: 'Ajuste de capacidade'
		});

		const result = await saveSlaPolicyVersion(draft);
		expect(result.ok).toBe(true);
		expect(mocks.createSlaPolicyVersion).toHaveBeenCalledTimes(1);
		const payload = mocks.createSlaPolicyVersion.mock.calls[0][0];
		expect(payload.justification).toBe('Ajuste de capacidade');
		expect(payload.matrix.assignment.triage.critical).toBe(4);
		expect(payload.development.defaultHours).toBe(40);
	});

	it('mapeia 409 como conflito amigável', async () => {
		const draft = toSlaPolicyDraft(structuredClone(DEFAULT_SLA_POLICY_VERSION));
		draft.justification = 'Ajuste';
		mocks.createSlaPolicyVersion.mockRejectedValue(new ApiError(409, 'Conflito', 'conflict'));
		const result = await saveSlaPolicyVersion(draft);
		expect(result).toEqual({
			ok: false,
			error: { status: 409, code: 'conflict', message: 'Conflito' }
		});
	});
});
