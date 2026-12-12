import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SlaPolicyCard from './SlaPolicyCard.svelte';
import {
	DEFAULT_SLA_CALENDAR,
	DEFAULT_SLA_CONSUMPTION_TRIGGERS,
	DEFAULT_SLA_DEVELOPMENT_PARAMS,
	DEFAULT_SLA_MATRIX,
	DEFAULT_SLA_POLICY_VIEW,
	DEFAULT_SLA_STAGE_ENABLED
} from '$lib/config/sla-policy.defaults';
import {
	SLA_PRIORITY_BY_ID,
	SLA_PRIORITY_IDS,
	type SlaAssignmentContext,
	type SlaMatrixValues,
	type SlaPolicyVersionResponse,
	type SlaPolicyView
} from '$lib/types/sla-policy';

type SaveService = typeof import('$lib/config/sla-policy.service').saveSlaPolicyVersion;
type ActivateService = typeof import('$lib/config/sla-policy.service').activateSlaPolicyVersion;
type LoadDetailService = typeof import('$lib/config/sla-policy.service').loadSlaPolicyVersionDetail;

const mocks = vi.hoisted(() => ({
	page: {
		url: new URL('http://localhost/configuracoes'),
		data: {
			user: {
				id: '1',
				name: 'Pessoa Fictícia',
				email: 'pessoa@exemplo.invalid',
				avatarUrl: null,
				profile: { id: '3', name: 'Administrador', isRoot: false },
				isRoot: false,
				mustChangePassword: false,
				permissions: [{ key: 'sla_policy:manage', custody: 'global' }]
			}
		}
	},
	fetchSlaPolicy: vi.fn(),
	createSlaPolicyVersion: vi.fn(),
	listSlaPolicyVersions: vi.fn(),
	getSlaPolicyVersion: vi.fn(),
	activateSlaPolicyVersion: vi.fn(),
	saveSlaPolicyVersion: vi.fn(),
	activateSlaPolicyVersionService: vi.fn(),
	loadSlaPolicyVersionDetailService: vi.fn(),
	actualSave: undefined as SaveService | undefined,
	actualActivate: undefined as ActivateService | undefined,
	actualLoadDetail: undefined as LoadDetailService | undefined,
	notifySectionSave: vi.fn(() => true),
	invalidateAll: vi.fn(),
	goto: vi.fn()
}));

vi.mock('$app/state', () => ({ page: mocks.page }));
vi.mock('$app/navigation', () => ({ invalidateAll: mocks.invalidateAll, goto: mocks.goto }));
vi.mock('$app/paths', () => ({
	resolve: (route: string) => route.replace(/\/\([^)]*\)/g, '')
}));
vi.mock('$lib/services/access.service', () => ({ has: () => true }));
vi.mock('$lib/api/sla-policy.api', () => ({
	fetchSlaPolicy: mocks.fetchSlaPolicy,
	createSlaPolicyVersion: mocks.createSlaPolicyVersion,
	listSlaPolicyVersions: mocks.listSlaPolicyVersions,
	getSlaPolicyVersion: mocks.getSlaPolicyVersion,
	activateSlaPolicyVersion: mocks.activateSlaPolicyVersion
}));
vi.mock('$lib/config/sla-policy.service', async () => {
	const actual = await vi.importActual<typeof import('$lib/config/sla-policy.service')>(
		'$lib/config/sla-policy.service'
	);
	mocks.actualSave = actual.saveSlaPolicyVersion;
	mocks.actualActivate = actual.activateSlaPolicyVersion;
	mocks.actualLoadDetail = actual.loadSlaPolicyVersionDetail;
	return {
		...actual,
		saveSlaPolicyVersion: mocks.saveSlaPolicyVersion,
		activateSlaPolicyVersion: mocks.activateSlaPolicyVersionService,
		loadSlaPolicyVersionDetail: mocks.loadSlaPolicyVersionDetailService
	};
});
vi.mock('$lib/utils/feedback', () => ({ notifySectionSave: mocks.notifySectionSave }));

const NOW = '2026-12-09T12:00:00.000Z';

const INITIAL_VIEW: SlaPolicyView = structuredClone(DEFAULT_SLA_POLICY_VIEW);

function versionResponse(state: SlaPolicyVersionResponse['state']): SlaPolicyVersionResponse {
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
		versionId: 2,
		versionNumber: 2,
		state,
		justification: 'Versão fictícia',
		createdBy: 'Pessoa Fictícia',
		createdAt: NOW,
		activatedBy: state === 'draft' ? null : 'Pessoa Fictícia',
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

describe('SlaPolicyCard', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.notifySectionSave.mockReturnValue(true);
		mocks.createSlaPolicyVersion.mockResolvedValue(versionResponse('draft'));
		mocks.activateSlaPolicyVersion.mockResolvedValue(versionResponse('active'));
		mocks.saveSlaPolicyVersion.mockImplementation((payload: unknown, fetchImpl?: typeof fetch) =>
			mocks.actualSave?.(payload as Parameters<SaveService>[0], fetchImpl)
		);
		mocks.activateSlaPolicyVersionService.mockImplementation(
			(id: string, fetchImpl?: typeof fetch) => mocks.actualActivate?.(id, fetchImpl)
		);
		mocks.loadSlaPolicyVersionDetailService.mockImplementation(
			(id: string, fetchImpl?: typeof fetch) => mocks.actualLoadDetail?.(id, fetchImpl)
		);
	});

	it('renderiza estados de erro e vazio', () => {
		const { rerender } = render(SlaPolicyCard, {
			props: {
				initial: null,
				loadError: {
					status: 404,
					code: 'sla_policy_no_active_version',
					message: 'Nenhuma versão vigente da política de SLA foi encontrada.'
				},
				versions: [],
				historyQuery: {},
				pageInfo: null,
				detail: null,
				detailError: null
			}
		});
		expect(screen.getAllByRole('alert')[0]).toHaveTextContent(
			'Não foi possível carregar a política de SLA.'
		);
		expect(screen.getAllByText(/Nenhuma versão vigente/).length).toBeGreaterThan(0);

		rerender({
			initial: null,
			loadError: null,
			versions: [],
			historyQuery: {},
			pageInfo: null,
			detail: null,
			detailError: null
		});
		expect(screen.getByRole('status')).toHaveTextContent(
			'Nenhuma versão vigente da política de SLA foi encontrada.'
		);
	});

	it('bloqueia salvar sem justificativa e salva payload válido', async () => {
		render(SlaPolicyCard, {
			props: {
				initial: structuredClone(INITIAL_VIEW),
				loadError: null,
				versions: [],
				historyQuery: {},
				pageInfo: null,
				detail: null,
				detailError: null
			}
		});

		const save = screen.getByRole('button', { name: 'Salvar' });
		expect(save).toBeDisabled();

		await fireEvent.input(screen.getByLabelText(/Justificativa/), {
			target: { value: 'Ajuste de capacidade' }
		});
		expect(screen.getByRole('button', { name: 'Salvar' })).not.toBeDisabled();

		await fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
		await waitFor(() => {
			expect(mocks.createSlaPolicyVersion).toHaveBeenCalledTimes(1);
		});
		const payload = mocks.createSlaPolicyVersion.mock.calls[0][0];
		expect(payload.justification).toBe('Ajuste de capacidade');
		expect(payload.stages).toHaveLength(5);
		expect(payload.targets.length).toBeGreaterThan(0);
		expect(payload.calendar.intervals[0].weekday).toBe(1);
		expect(await screen.findByText(/Versão criada como rascunho/)).toBeInTheDocument();

		await fireEvent.input(screen.getByLabelText('Mínimo (h)'), { target: { value: '5' } });
		await waitFor(() => {
			expect(screen.queryByText(/Versão criada como rascunho/)).not.toBeInTheDocument();
		});
	});

	it('mostra validação contínua para desenvolvimento inválido', async () => {
		render(SlaPolicyCard, {
			props: {
				initial: structuredClone(DEFAULT_SLA_POLICY_VIEW),
				loadError: null,
				versions: [],
				historyQuery: {},
				pageInfo: null,
				detail: null,
				detailError: null
			}
		});
		await fireEvent.input(screen.getByLabelText(/Justificativa/), { target: { value: 'ok' } });
		await fireEvent.input(screen.getByLabelText('Mínimo (h)'), { target: { value: '50' } });
		const message = screen.getByText(/Parâmetros de desenvolvimento inválidos/);
		expect(message.closest('[aria-live="polite"]')).not.toBeNull();
		expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
	});

	it('desligar etapa com metas preenchidas permite salvar', async () => {
		render(SlaPolicyCard, {
			props: {
				initial: structuredClone(DEFAULT_SLA_POLICY_VIEW),
				loadError: null,
				versions: [],
				historyQuery: {},
				pageInfo: null,
				detail: null,
				detailError: null
			}
		});

		await fireEvent.input(screen.getByLabelText(/Justificativa/), {
			target: { value: 'Desativar triagem' }
		});
		await fireEvent.click(screen.getByRole('checkbox', { name: 'Triagem' }));
		expect(screen.getByLabelText('Triagem Baixa')).toHaveValue(0);
		expect(screen.getByLabelText('Triagem Baixa')).toBeDisabled();
		await fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

		await waitFor(() => {
			expect(mocks.createSlaPolicyVersion).toHaveBeenCalledTimes(1);
		});
		const payload = mocks.createSlaPolicyVersion.mock.calls[0][0];
		expect(
			payload.stages.find((stage: { stageKey: string }) => stage.stageKey === 'triage')
		).toEqual({
			stageKey: 'triage',
			slaEnabled: false
		});
		expect(
			payload.targets.some((target: { stageKey: string }) => target.stageKey === 'triage')
		).toBe(false);
	});

	it('renderiza cada painel uma única vez e na ordem esperada', () => {
		render(SlaPolicyCard, {
			props: {
				initial: structuredClone(INITIAL_VIEW),
				loadError: null,
				versions: [],
				historyQuery: {},
				pageInfo: null,
				detail: null,
				detailError: null
			}
		});

		const text = document.body.textContent ?? '';
		const occurrences = (value: string): number => text.split(value).length - 1;
		for (const title of [
			'Matriz de Metas por Prioridade',
			'Calendário de Atendimento',
			'Gatilhos de Consumo',
			'Nenhum feriado personalizado cadastrado.'
		]) {
			expect(occurrences(title)).toBe(1);
		}

		const ordered = [
			'Versão 1',
			'Nova versão',
			'Matriz de Metas por Prioridade',
			'Calendário de Atendimento',
			'Gatilhos de Consumo',
			'Justificativa'
		].map((title) => text.indexOf(title));
		expect(ordered.every((index) => index >= 0)).toBe(true);
		expect(ordered).toEqual([...ordered].sort((a, b) => a - b));
	});

	it('recria o draft quando a id da versão vigente muda', async () => {
		const { rerender } = render(SlaPolicyCard, {
			props: {
				initial: structuredClone(DEFAULT_SLA_POLICY_VIEW),
				loadError: null,
				versions: [],
				historyQuery: {},
				pageInfo: null,
				detail: null,
				detailError: null
			}
		});

		await fireEvent.input(screen.getByLabelText(/Justificativa/), {
			target: { value: 'Rascunho anterior' }
		});
		expect(screen.getByLabelText(/Justificativa/)).toHaveValue('Rascunho anterior');

		rerender({
			initial: { ...structuredClone(DEFAULT_SLA_POLICY_VIEW), id: 'outra-versao' },
			loadError: null,
			versions: [],
			historyQuery: {},
			pageInfo: null,
			detail: null,
			detailError: null
		});
		expect(screen.getByLabelText(/Justificativa/)).toHaveValue('');
	});
});
