import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '$lib/types/result';
import {
	activateSlaPolicyVersion,
	isSlaVersionId,
	loadSlaPolicyHistory,
	loadSlaPolicyStrict,
	loadSlaPolicyVersionDetail,
	loadSlaTimezones,
	parseSlaPolicyHistoryQuery,
	saveSlaPolicyVersion,
	validateSlaPolicyDraft
} from './sla-policy.service';
import {
	DEFAULT_SLA_CALENDAR,
	DEFAULT_SLA_CONSUMPTION_TRIGGERS,
	DEFAULT_SLA_DEVELOPMENT_PARAMS,
	DEFAULT_SLA_MATRIX,
	DEFAULT_SLA_POLICY_VIEW,
	DEFAULT_SLA_STAGE_ENABLED,
	toSlaPolicyDraft
} from './sla-policy.defaults';
import {
	SLA_PRIORITY_BY_ID,
	SLA_PRIORITY_IDS,
	type SlaAssignmentContext,
	type SlaMatrixValues,
	type SlaPolicyActiveResponse,
	type SlaPolicyVersionResponse
} from '$lib/types/sla-policy';

const mocks = vi.hoisted(() => ({
	fetchSlaPolicy: vi.fn(),
	fetchSlaTimezones: vi.fn(),
	createSlaPolicyVersion: vi.fn(),
	listSlaPolicyVersions: vi.fn(),
	getSlaPolicyVersion: vi.fn(),
	activateSlaPolicyVersion: vi.fn()
}));

vi.mock('$lib/api/sla-policy.api', () => mocks);

const NOW = '2026-12-09T12:00:00.000Z';

function versionResponse(
	state: SlaPolicyVersionResponse['state'] = 'draft'
): SlaPolicyVersionResponse {
	const targets = (['assignment', 'triage', 'mapping', 'homologation'] as const).flatMap(
		(stageKey) =>
			SLA_PRIORITY_IDS.flatMap((priorityId) => {
				const contexts: (SlaAssignmentContext | null)[] =
					stageKey === 'assignment' ? ['assignment_triage', 'assignment_mapping'] : [null];
				return contexts.map((context) => {
					const values: SlaMatrixValues =
						stageKey === 'assignment'
							? DEFAULT_SLA_MATRIX.assignment[
									context === 'assignment_triage' ? 'triage' : 'mapping'
								]
							: DEFAULT_SLA_MATRIX[stageKey];
					return {
						stageKey,
						context,
						priorityId,
						targetMinutes: Math.round(values[SLA_PRIORITY_BY_ID[priorityId]] * 60)
					};
				});
			})
	);

	return {
		versionId: 7,
		versionNumber: 7,
		state,
		justification: 'Versão de teste',
		createdBy: 'mock-admin',
		createdAt: NOW,
		activatedBy: state === 'draft' ? null : 'mock-admin',
		activatedAt: state === 'draft' ? null : NOW,
		effectiveFrom: state === 'draft' ? null : NOW.slice(0, 10),
		cutoverAt: state === 'draft' ? null : NOW,
		stages: (['assignment', 'triage', 'mapping', 'development', 'homologation'] as const).map(
			(stageKey) => ({ stageKey, slaEnabled: DEFAULT_SLA_STAGE_ENABLED[stageKey] })
		),
		targets,
		development: structuredClone(DEFAULT_SLA_DEVELOPMENT_PARAMS),
		calendar: structuredClone(DEFAULT_SLA_CALENDAR),
		consumptionTriggers: structuredClone(DEFAULT_SLA_CONSUMPTION_TRIGGERS)
	};
}

function activeResponse(): SlaPolicyActiveResponse {
	return {
		...versionResponse('active'),
		state: 'active' as const,
		activatedBy: 'mock-admin',
		activatedAt: NOW,
		effectiveFrom: NOW.slice(0, 10),
		cutoverAt: NOW
	};
}

describe('sla-policy.service', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('carrega a versão vigente no formato do contrato', async () => {
		mocks.fetchSlaPolicy.mockResolvedValue(activeResponse());
		const result = await loadSlaPolicyStrict();
		expect(result.ok).toBe(true);
		if (result.ok) {
			expect(result.data.status).toBe('active');
			expect(result.data.calendar.timezone).toBe('America/Sao_Paulo');
			expect(result.data.matrix.assignment.triage.critical).toBe(4);
			expect(result.data.consumptionTriggers).toHaveLength(15);
		}
	});

	it('rejeita resposta no formato antigo sem aplicar defaults', async () => {
		mocks.fetchSlaPolicy.mockResolvedValue({
			id: 'sla-1',
			status: 'active',
			matrix: DEFAULT_SLA_MATRIX
		});
		const result = await loadSlaPolicyStrict();
		expect(result).toEqual({
			ok: false,
			error: { message: 'Resposta inválida da política de SLA.' }
		});
	});

	it('rejeita resposta com state diferente de active na leitura vigente', async () => {
		mocks.fetchSlaPolicy.mockResolvedValue(versionResponse('draft'));
		const result = await loadSlaPolicyStrict();
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error.message).toContain('não está vigente');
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
		const draft = toSlaPolicyDraft(DEFAULT_SLA_POLICY_VIEW);
		draft.justification = '   ';
		const result = await saveSlaPolicyVersion(draft);
		expect(result.ok).toBe(false);
		expect(mocks.createSlaPolicyVersion).not.toHaveBeenCalled();
	});

	it('bloqueia min/default/max inválidos', () => {
		const draft = toSlaPolicyDraft(DEFAULT_SLA_POLICY_VIEW);
		draft.development = { minHours: 10, defaultHours: 8, maxHours: 160 };
		expect(validateSlaPolicyDraft(draft).valid).toBe(false);
	});

	it('rejeita etapa desabilitada com meta ativa no draft cru', async () => {
		const draft = toSlaPolicyDraft(DEFAULT_SLA_POLICY_VIEW);
		draft.justification = 'Ajuste';
		draft.slaEnabled.triage = false;

		const validation = validateSlaPolicyDraft(draft);
		expect(validation.valid).toBe(false);
		expect(validation.message).toContain('desabilitada não pode ter meta ativa');

		const result = await saveSlaPolicyVersion(draft);
		expect(result.ok).toBe(false);
		expect(mocks.createSlaPolicyVersion).not.toHaveBeenCalled();
	});

	it('salva etapa desabilitada com a matriz zerada, sem metas nem gatilhos para a etapa', async () => {
		const draft = toSlaPolicyDraft(DEFAULT_SLA_POLICY_VIEW);
		draft.justification = 'Ajuste';
		draft.slaEnabled.triage = false;
		draft.matrix.triage = { low: 0, medium: 0, high: 0, critical: 0 };

		mocks.createSlaPolicyVersion.mockResolvedValue(versionResponse('draft'));
		const result = await saveSlaPolicyVersion(draft);
		expect(result.ok).toBe(true);
		const payload = mocks.createSlaPolicyVersion.mock.calls[0][0];
		expect(
			payload.targets.some((target: { stageKey: string }) => target.stageKey === 'triage')
		).toBe(false);
		expect(
			payload.consumptionTriggers.some(
				(trigger: { stageKey: string }) => trigger.stageKey === 'triage'
			)
		).toBe(false);
	});

	it('envia o payload atômico exigido pelo contrato', async () => {
		const draft = toSlaPolicyDraft(DEFAULT_SLA_POLICY_VIEW);
		draft.justification = 'Ajuste de capacidade';
		mocks.createSlaPolicyVersion.mockResolvedValue(versionResponse('draft'));

		const result = await saveSlaPolicyVersion(draft);
		expect(result.ok).toBe(true);
		const payload = mocks.createSlaPolicyVersion.mock.calls[0][0];
		expect(Object.keys(payload).sort()).toEqual([
			'calendar',
			'consumptionTriggers',
			'development',
			'justification',
			'stages',
			'targets'
		]);
		expect(payload.justification).toBe('Ajuste de capacidade');
		expect(payload.stages).toHaveLength(5);
		expect(payload.targets).toHaveLength(20);
		expect(payload.targets[0]).toMatchObject({
			stageKey: 'assignment',
			context: 'assignment_triage',
			priorityId: 4,
			targetMinutes: 240
		});
		expect(payload.development).toEqual(DEFAULT_SLA_DEVELOPMENT_PARAMS);
		expect(payload.calendar.intervals[0]).toEqual({
			weekday: 1,
			startTime: '09:00',
			endTime: '12:00'
		});
		expect(payload.consumptionTriggers[0]).toEqual({
			stageKey: 'assignment',
			thresholdPercent: 70
		});
	});

	it('trata 409 por código na criação', async () => {
		const draft = toSlaPolicyDraft(DEFAULT_SLA_POLICY_VIEW);
		draft.justification = 'Ajuste';

		mocks.createSlaPolicyVersion.mockRejectedValueOnce(
			new ApiError(409, 'Conflito técnico', 'sla_enabled_target_conflict')
		);
		const first = await saveSlaPolicyVersion(draft);
		expect(first).toEqual({
			ok: false,
			error: {
				status: 409,
				code: 'sla_enabled_target_conflict',
				message: 'Há metas ativas em etapas desabilitadas. Revise a matriz antes de salvar.'
			}
		});

		mocks.createSlaPolicyVersion.mockRejectedValueOnce(
			new ApiError(409, 'Conflito técnico', 'sla_policy_version_conflict')
		);
		const second = await saveSlaPolicyVersion(draft);
		expect(second.ok).toBe(false);
		if (!second.ok) expect(second.error.message).toContain('Outra versão');
	});

	it('mapeia 403 ao salvar para mensagem de permissão', async () => {
		const draft = toSlaPolicyDraft(DEFAULT_SLA_POLICY_VIEW);
		draft.justification = 'Ajuste';
		mocks.createSlaPolicyVersion.mockRejectedValue(new ApiError(403, 'Forbidden', 'forbidden'));
		const result = await saveSlaPolicyVersion(draft);
		expect(result).toEqual({
			ok: false,
			error: {
				status: 403,
				code: 'forbidden',
				message: 'Você não tem permissão para salvar a política de SLA.'
			}
		});
	});

	it('exibe campos do erro 400 sem texto técnico', async () => {
		const draft = toSlaPolicyDraft(DEFAULT_SLA_POLICY_VIEW);
		draft.justification = 'Ajuste';
		mocks.createSlaPolicyVersion.mockRejectedValue(
			Object.assign(new ApiError(400, 'Zod error', 'validation_error'), {
				fields: { justification: 'Campo obrigatório.' }
			})
		);
		const result = await saveSlaPolicyVersion(draft);
		expect(result).toEqual({
			ok: false,
			error: {
				status: 400,
				code: 'validation_error',
				message: 'Revise os campos destacados e tente novamente.',
				fields: { justification: 'Campo obrigatório.' }
			}
		});
	});

	it('lê o histórico no envelope data/page', async () => {
		mocks.listSlaPolicyVersions.mockResolvedValue({
			data: [
				{
					versionId: 7,
					versionNumber: 7,
					state: 'active',
					justification: 'Versão vigente',
					createdBy: 'seed',
					createdAt: NOW,
					activatedBy: 'seed',
					activatedAt: NOW,
					effectiveFrom: NOW.slice(0, 10),
					cutoverAt: NOW
				}
			],
			page: 1,
			pageSize: 20,
			total: 1,
			totalPages: 1
		});
		const result = await loadSlaPolicyHistory();
		expect(result.ok).toBe(true);
		if (result.ok) {
			expect(result.data.items[0].versionId).toBe(7);
			expect(result.data.total).toBe(1);
		}
	});

	it('trata 409 por código na ativação', async () => {
		mocks.activateSlaPolicyVersion.mockRejectedValue(
			new ApiError(409, 'Conflito técnico', 'sla_policy_version_immutable')
		);
		const result = await activateSlaPolicyVersion('7');
		expect(result).toEqual({
			ok: false,
			error: {
				status: 409,
				code: 'sla_policy_version_immutable',
				message: 'Essa versão foi substituída e não pode ser ativada.'
			}
		});
	});

	it('valida o draft normalizado para calendário e gatilhos', () => {
		const draft = toSlaPolicyDraft(DEFAULT_SLA_POLICY_VIEW);
		draft.justification = 'Ajuste';
		draft.calendar = { ...draft.calendar, intervals: [] };
		expect(validateSlaPolicyDraft(draft).message).toContain('intervalo');

		draft.calendar = structuredClone(DEFAULT_SLA_CALENDAR);
		draft.consumptionTriggers = [{ stageKey: 'triage', thresholdPercent: 101 }];
		expect(validateSlaPolicyDraft(draft).message).toContain('limiar');
	});

	it('distingue feriados na mesma data por escopo e valor', () => {
		const draft = toSlaPolicyDraft(DEFAULT_SLA_POLICY_VIEW);
		draft.justification = 'Ajuste';
		draft.calendar = {
			...structuredClone(DEFAULT_SLA_CALENDAR),
			holidays: [
				{
					date: '2026-12-25',
					name: 'Natal fictício A',
					scope: 'municipal',
					scopeValue: '3550308',
					description: null
				},
				{
					date: '2026-12-25',
					name: 'Natal fictício B',
					scope: 'municipal',
					scopeValue: '3509502',
					description: 'Feriado municipal B'
				}
			]
		};
		expect(validateSlaPolicyDraft(draft).valid).toBe(true);

		draft.calendar.holidays[1].scopeValue = '3550308';
		expect(validateSlaPolicyDraft(draft).message).toContain('duplicados');
	});

	it('valida nome, UF, código IBGE e descrição opcional do feriado (backend#344)', () => {
		const draft = toSlaPolicyDraft(DEFAULT_SLA_POLICY_VIEW);
		draft.justification = 'Ajuste';
		const withHoliday = (holiday: (typeof draft.calendar.holidays)[number]) => {
			draft.calendar = { ...structuredClone(DEFAULT_SLA_CALENDAR), holidays: [holiday] };
			return validateSlaPolicyDraft(draft);
		};
		const baseHoliday = {
			date: '2026-12-25',
			name: 'Natal fictício',
			scope: 'national' as const,
			scopeValue: null,
			description: null
		};
		expect(withHoliday(baseHoliday).valid).toBe(true);
		expect(withHoliday({ ...baseHoliday, name: '  ' }).message).toContain('Nomeie');
		expect(withHoliday({ ...baseHoliday, scope: 'state', scopeValue: 'XX' }).message).toContain(
			'UF'
		);
		// UF em minúsculas é aceita no cliente e normalizada no salvamento.
		expect(withHoliday({ ...baseHoliday, scope: 'state', scopeValue: 'sp' }).valid).toBe(true);
		expect(
			withHoliday({ ...baseHoliday, scope: 'municipal', scopeValue: 'São Paulo' }).message
		).toContain('código IBGE');
		expect(
			withHoliday({ ...baseHoliday, scope: 'municipal', scopeValue: '9999999' }).message
		).toContain('código IBGE');
		expect(withHoliday({ ...baseHoliday, scope: 'municipal', scopeValue: '3550308' }).valid).toBe(
			true
		);
	});

	it('rejeita fuso que não é um IANA conhecido', () => {
		const draft = toSlaPolicyDraft(DEFAULT_SLA_POLICY_VIEW);
		draft.justification = 'Ajuste';
		draft.calendar = { ...structuredClone(DEFAULT_SLA_CALENDAR), timezone: 'Marte/Olympus_Mons' };
		expect(validateSlaPolicyDraft(draft).message).toContain('fuso horário');
	});

	it('normaliza feriado e fuso ao montar o payload de salvamento', async () => {
		const draft = toSlaPolicyDraft(DEFAULT_SLA_POLICY_VIEW);
		draft.justification = '  Ajuste  ';
		draft.calendar = {
			...structuredClone(DEFAULT_SLA_CALENDAR),
			timezone: ' America/Sao_Paulo ',
			holidays: [
				{
					date: '2026-12-25',
					name: '  Natal fictício  ',
					scope: 'state',
					scopeValue: 'sp',
					description: '   '
				}
			]
		};
		mocks.createSlaPolicyVersion.mockResolvedValue(versionResponse('draft'));
		const result = await saveSlaPolicyVersion(draft);
		expect(result.ok).toBe(true);
		const payload = mocks.createSlaPolicyVersion.mock.calls[0][0];
		expect(payload.calendar.timezone).toBe('America/Sao_Paulo');
		expect(payload.calendar.holidays).toEqual([
			{
				date: '2026-12-25',
				name: 'Natal fictício',
				scope: 'state',
				scopeValue: 'SP',
				description: null
			}
		]);
	});

	it('carrega lista de fusos do endpoint e trata formato inválido', async () => {
		mocks.fetchSlaTimezones.mockResolvedValueOnce({
			data: ['America/Sao_Paulo', 'America/Manaus', 'America/Sao_Paulo']
		});
		const ok = await loadSlaTimezones();
		expect(ok).toEqual({ ok: true, data: ['America/Sao_Paulo', 'America/Manaus'] });

		mocks.fetchSlaTimezones.mockResolvedValueOnce({ data: ['America/Sao_Paulo', 42] });
		const invalid = await loadSlaTimezones();
		expect(invalid.ok).toBe(false);

		// Lista vazia é tratada como resposta inválida (mesma degradação do erro).
		mocks.fetchSlaTimezones.mockResolvedValueOnce({ data: [] });
		expect((await loadSlaTimezones()).ok).toBe(false);
		expect(mocks.fetchSlaTimezones).toHaveBeenCalledWith(undefined);
	});

	it('lê feriados no contrato novo e no legado sem name', async () => {
		const current = activeResponse();
		current.calendar.holidays = [
			{
				date: '2026-12-25',
				name: 'Natal',
				scope: 'national',
				scopeValue: null,
				description: null
			}
		];
		mocks.fetchSlaPolicy.mockResolvedValue(current);
		const loaded = await loadSlaPolicyStrict();
		expect(loaded.ok).toBe(true);
		if (loaded.ok) {
			expect(loaded.data.calendar.holidays).toEqual(current.calendar.holidays);
		}

		const legacy = activeResponse() as unknown as { calendar: { holidays: unknown[] } };
		legacy.calendar.holidays = [
			{ date: '2026-12-25', scope: 'national', scopeValue: null, description: 'Natal legado' }
		];
		mocks.fetchSlaPolicy.mockResolvedValue(legacy);
		const loadedLegacy = await loadSlaPolicyStrict();
		expect(loadedLegacy.ok).toBe(true);
		if (loadedLegacy.ok) {
			expect(loadedLegacy.data.calendar.holidays).toEqual([
				{
					date: '2026-12-25',
					name: 'Natal legado',
					scope: 'national',
					scopeValue: null,
					description: 'Natal legado'
				}
			]);
			// O draft resolvido (com o fallback de nome) passa na validação semântica.
			const legacyDraft = toSlaPolicyDraft(loadedLegacy.data);
			legacyDraft.justification = 'Ajuste';
			expect(validateSlaPolicyDraft(legacyDraft).valid).toBe(true);
		}
	});

	it('analisa filtro, paginação e identificador de versão da URL', () => {
		expect(
			parseSlaPolicyHistoryQuery(new URLSearchParams('state=draft&page=2&pageSize=10'))
		).toEqual({ state: 'draft', page: 2, pageSize: 10 });
		expect(
			parseSlaPolicyHistoryQuery(new URLSearchParams('state=invalido&page=0&pageSize=1000'))
		).toEqual({});
		expect(isSlaVersionId('7')).toBe(true);
		expect(isSlaVersionId('abc')).toBe(false);
		expect(isSlaVersionId('')).toBe(false);
	});

	it('repassa filtro e paginação para a API do histórico', async () => {
		mocks.listSlaPolicyVersions.mockResolvedValue({
			data: [],
			page: 2,
			pageSize: 10,
			total: 0,
			totalPages: 1
		});
		const result = await loadSlaPolicyHistory({ state: 'draft', page: 2, pageSize: 10 });
		expect(mocks.listSlaPolicyVersions).toHaveBeenCalledWith(
			{ state: 'draft', page: 2, pageSize: 10 },
			undefined
		);
		expect(result.ok).toBe(true);
		if (result.ok) {
			expect(result.data).toMatchObject({ page: 2, pageSize: 10, total: 0, totalPages: 1 });
		}
	});

	it('carrega detalhe da versão e mapeia 404', async () => {
		mocks.getSlaPolicyVersion.mockResolvedValueOnce(versionResponse('draft'));
		const ok = await loadSlaPolicyVersionDetail('7');
		expect(ok.ok).toBe(true);
		if (ok.ok) {
			expect(ok.data.id).toBe('7');
			expect(ok.data.status).toBe('draft');
			expect(ok.data.calendar.intervals[0].weekday).toBe(1);
		}

		mocks.getSlaPolicyVersion.mockRejectedValueOnce(
			new ApiError(404, 'Not found', 'sla_policy_version_not_found')
		);
		expect(await loadSlaPolicyVersionDetail('99')).toEqual({
			ok: false,
			error: {
				status: 404,
				code: 'sla_policy_version_not_found',
				message: 'A versão selecionada não foi encontrada.'
			}
		});

		mocks.getSlaPolicyVersion.mockRejectedValueOnce(
			new ApiError(409, 'Conflict', 'unexpected_conflict')
		);
		const conflict = await loadSlaPolicyVersionDetail('7');
		expect(conflict.ok).toBe(false);
		if (!conflict.ok) {
			expect(conflict.error.message).toContain('Não foi possível carregar a versão');
			expect(conflict.error.message).not.toContain('ativar');
		}
	});

	it('ativa uma versão e devolve o modelo atualizado', async () => {
		mocks.activateSlaPolicyVersion.mockResolvedValue(activeResponse());
		const result = await activateSlaPolicyVersion('7');
		expect(mocks.activateSlaPolicyVersion).toHaveBeenCalledWith('7', undefined, undefined);
		expect(result.ok).toBe(true);
		if (result.ok) expect(result.data.status).toBe('active');
	});

	it('envia a justificativa aparada da ativação/reativação e omite quando vazia', async () => {
		mocks.activateSlaPolicyVersion.mockResolvedValue(activeResponse());
		await activateSlaPolicyVersion('7', '  Retornar por regressão  ');
		expect(mocks.activateSlaPolicyVersion).toHaveBeenLastCalledWith(
			'7',
			'Retornar por regressão',
			undefined
		);

		await activateSlaPolicyVersion('7', '   ');
		expect(mocks.activateSlaPolicyVersion).toHaveBeenLastCalledWith('7', undefined, undefined);
	});

	it('rejeita localmente justificativa de ativação acima de 1000 caracteres', async () => {
		const result = await activateSlaPolicyVersion('7', 'a'.repeat(1001));
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error.message).toContain('1000');
		expect(mocks.activateSlaPolicyVersion).not.toHaveBeenCalled();
	});

	it('mapeia 400 de justificativa na ativação', async () => {
		mocks.activateSlaPolicyVersion.mockRejectedValueOnce(
			new ApiError(400, 'Corpo inválido', 'validation_error')
		);
		const result = await activateSlaPolicyVersion('7', 'motivo');
		expect(result).toEqual({
			ok: false,
			error: {
				status: 400,
				code: 'validation_error',
				message: 'Revise a justificativa e tente novamente.'
			}
		});
	});
});
