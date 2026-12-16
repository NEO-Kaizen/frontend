import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_SLA_POLICY_VIEW } from '$lib/config/sla-policy.defaults';
import type {
	SlaPolicyHistoryQuery,
	SlaPolicyLoadError,
	SlaPolicyVersionSummary,
	SlaPolicyView
} from '$lib/types/sla-policy';
import SlaPolicyHistory from './SlaPolicyHistory.svelte';

const mocks = vi.hoisted(() => ({
	goto: vi.fn(),
	invalidateAll: vi.fn(),
	loadSlaPolicyVersionDetail: vi.fn(),
	activateSlaPolicyVersion: vi.fn(),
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
	}
}));

vi.mock('$app/state', () => ({ page: mocks.page }));
vi.mock('$app/navigation', () => ({
	goto: mocks.goto,
	invalidateAll: mocks.invalidateAll
}));
vi.mock('$app/paths', () => ({
	resolve: (route: string) => route.replace(/\/\([^)]*\)/g, '')
}));
vi.mock('$lib/api/sla-policy.api', () => ({
	fetchSlaPolicy: vi.fn(),
	createSlaPolicyVersion: vi.fn(),
	listSlaPolicyVersions: vi.fn(),
	getSlaPolicyVersion: vi.fn(),
	activateSlaPolicyVersion: vi.fn()
}));
vi.mock('$lib/config/sla-policy.service', async () => {
	const actual = await vi.importActual<typeof import('$lib/config/sla-policy.service')>(
		'$lib/config/sla-policy.service'
	);
	return {
		...actual,
		loadSlaPolicyVersionDetail: mocks.loadSlaPolicyVersionDetail,
		activateSlaPolicyVersion: mocks.activateSlaPolicyVersion
	};
});

function makeVersion(overrides: Partial<SlaPolicyVersionSummary> = {}): SlaPolicyVersionSummary {
	return {
		versionId: 1,
		versionNumber: 1,
		state: 'active',
		justification: 'Versão vigente fictícia',
		createdBy: 'Pessoa Fictícia',
		createdAt: '2026-12-01T10:00:00.000Z',
		activatedBy: 'Pessoa Fictícia',
		activatedAt: '2026-12-02T10:00:00.000Z',
		effectiveFrom: '2026-12-02',
		cutoverAt: null,
		...overrides
	};
}

function makeDetail(overrides: Partial<SlaPolicyView> = {}): SlaPolicyView {
	return {
		...structuredClone(DEFAULT_SLA_POLICY_VIEW),
		id: '1',
		versionNumber: 1,
		status: 'active',
		justification: 'Detalhe fictício',
		effectiveAt: '2026-12-02',
		cutoffAt: '2027-01-01',
		createdBy: 'Pessoa Fictícia',
		createdAt: '2026-12-01T10:00:00.000Z',
		calendar: {
			timezone: 'America/Sao_Paulo',
			intervals: [
				{ weekday: 7, startTime: '09:00', endTime: '13:00' },
				{ weekday: 1, startTime: '13:00', endTime: '18:00' }
			],
			holidays: [
				{
					date: '2026-12-25',
					name: 'Natal Fictício',
					scope: 'national',
					scopeValue: null,
					description: 'Feriado Fictício'
				}
			]
		},
		consumptionTriggers: [
			{ stageKey: 'triage', thresholdPercent: 70 },
			{ stageKey: 'development', thresholdPercent: 100 }
		],
		...overrides
	};
}

const VERSIONS = [
	makeVersion(),
	makeVersion({
		versionId: 2,
		versionNumber: 2,
		state: 'draft',
		justification: 'Rascunho fictício',
		activatedBy: null,
		activatedAt: null,
		effectiveFrom: null
	})
];

const PAGE_INFO = { page: 1, pageSize: 2, total: 6, totalPages: 3 };

if (!Element.prototype.animate) {
	Object.defineProperty(Element.prototype, 'animate', {
		configurable: true,
		value: () => ({ cancel: () => {}, playState: 'finished', currentTime: 0 })
	});
}

if (!Element.prototype.scrollIntoView) {
	Object.defineProperty(Element.prototype, 'scrollIntoView', {
		configurable: true,
		value: () => {}
	});
}

function confirmation() {
	const dialog = document.querySelector('dialog');
	if (!dialog) throw new Error('Diálogo de confirmação não encontrado.');
	return dialog;
}

function deferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((done) => {
		resolve = done;
	});
	return { promise, resolve };
}

function renderHistory(
	overrides: {
		versions?: SlaPolicyVersionSummary[];
		historyQuery?: SlaPolicyHistoryQuery;
		pageInfo?: typeof PAGE_INFO | null;
		loadError?: SlaPolicyLoadError | null;
		detail?: SlaPolicyView | null;
		detailError?: SlaPolicyLoadError | null;
		canEdit?: boolean;
		actorNames?: Record<string, string>;
	} = {}
) {
	return render(SlaPolicyHistory, {
		props: {
			versions: overrides.versions ?? VERSIONS,
			historyQuery: overrides.historyQuery ?? {},
			pageInfo: overrides.pageInfo === undefined ? PAGE_INFO : overrides.pageInfo,
			loadError: overrides.loadError ?? null,
			detail: overrides.detail ?? null,
			detailError: overrides.detailError ?? null,
			canEdit: overrides.canEdit ?? true,
			actorNames: overrides.actorNames
		}
	});
}

describe('SlaPolicyHistory', () => {
	beforeEach(() => {
		// Evita que implementações "once" não consumidas vazem entre testes.
		vi.resetAllMocks();
		mocks.page.url = new URL('http://localhost/configuracoes');
		mocks.loadSlaPolicyVersionDetail.mockResolvedValue({ ok: true, data: makeDetail() });
		mocks.activateSlaPolicyVersion.mockResolvedValue({ ok: true, data: makeDetail() });
	});

	it('renderiza filtro, lista e paginação com dados fictícios', () => {
		renderHistory();

		expect(
			screen.getByRole('combobox', { name: 'Filtrar versões por estado' })
		).toBeInTheDocument();
		expect(screen.getByText('Versão 1')).toBeInTheDocument();
		expect(screen.getByText('Versão 2')).toBeInTheDocument();
		expect(screen.getAllByText(/Pessoa Fictícia/).length).toBeGreaterThan(0);
		expect(screen.getByText(/Exibindo 1–2 de 6 versões/)).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Próxima página' })).toBeInTheDocument();
		expect(
			screen.getByText(/70% indicador visual de atenção.*nova versão imutável\./s)
		).toBeInTheDocument();
	});

	it('exibe o nome do usuário no lugar do id de createdBy', () => {
		renderHistory({
			versions: [makeVersion({ createdBy: '102' })],
			actorNames: { '102': 'Maria Silva' }
		});

		expect(screen.getByText(/Criada por Maria Silva em/)).toBeInTheDocument();
	});

	it('troca o filtro, navega com state=draft e remove page', async () => {
		mocks.page.url = new URL('http://localhost/configuracoes?page=2&state=active');
		renderHistory();

		await fireEvent.click(screen.getByRole('button', { name: 'Abrir opções' }));
		await fireEvent.click(screen.getByRole('option', { name: 'Rascunho' }));

		expect(mocks.goto).toHaveBeenCalledWith('/configuracoes?state=draft', expect.any(Object));
	});

	it('navega para a página 2 mantendo state e versao', async () => {
		mocks.page.url = new URL('http://localhost/configuracoes?state=draft&versao=1');
		renderHistory({ historyQuery: { state: 'draft' } });

		await fireEvent.click(screen.getByRole('button', { name: '2' }));

		expect(mocks.goto).toHaveBeenCalledWith(
			'/configuracoes?state=draft&versao=1&page=2',
			expect.any(Object)
		);
		expect(mocks.goto.mock.calls[0][1]).toMatchObject({ replaceState: false });
	});

	it('abre o detalhe com versao=1 na URL', async () => {
		renderHistory();

		await fireEvent.click(
			within(screen.getByText('Versão 1').closest('li')!).getByRole('button', {
				name: 'Ver detalhe'
			})
		);

		expect(mocks.goto).toHaveBeenCalledWith('/configuracoes?versao=1', expect.any(Object));
	});

	it('exibe justificativa, calendário e gatilhos do detalhe recebido em um modal', () => {
		renderHistory({ detail: makeDetail() });

		const detail = screen.getByRole('dialog', { name: /Detalhe da versão 1/ });
		expect(within(detail).getByText('Detalhe fictício')).toBeInTheDocument();
		expect(within(detail).getByText('Horário de Brasília')).toBeInTheDocument();
		expect(within(detail).getByText('Domingo')).toBeInTheDocument();
		expect(within(detail).getByText(/09:00–13:00/)).toBeInTheDocument();
		expect(within(detail).getByText('25/12/2026')).toBeInTheDocument();
		expect(within(detail).getByText(/Nacional.*Feriado Fictício/)).toBeInTheDocument();
		expect(within(detail).getByText('70%')).toBeInTheDocument();
		expect(within(detail).getByText('100%')).toBeInTheDocument();
		expect(within(detail).getByRole('button', { name: 'Fechar detalhes' })).toBeInTheDocument();
	});

	it('não expõe identificadores técnicos de fuso no detalhe', () => {
		renderHistory({ detail: makeDetail() });

		const detail = screen.getByRole('dialog', { name: /Detalhe da versão 1/ });
		expect(within(detail).queryByText(/America\/Sao_Paulo/)).not.toBeInTheDocument();
		expect(within(detail).queryByText(/2026-12-02T/)).not.toBeInTheDocument();
	});

	it('fecha o detalhe removendo versao da URL', async () => {
		mocks.page.url = new URL('http://localhost/configuracoes?versao=1&state=draft');
		renderHistory({ detail: makeDetail() });

		await fireEvent.click(screen.getByRole('button', { name: 'Fechar detalhes' }));

		expect(mocks.goto).toHaveBeenCalledWith('/configuracoes?state=draft', expect.any(Object));
	});

	it('busca o detalhe ao abrir a confirmação quando a prop não é da mesma versão', async () => {
		const draft = makeVersion({ versionId: 2, versionNumber: 2, state: 'draft' });
		mocks.loadSlaPolicyVersionDetail.mockResolvedValueOnce({
			ok: true,
			data: makeDetail({
				id: '2',
				versionNumber: 2,
				effectiveAt: '2026-11-01',
				cutoffAt: '2026-12-01'
			})
		});
		renderHistory({ versions: [draft] });

		await fireEvent.click(screen.getByRole('button', { name: 'Ativar' }));

		expect(mocks.loadSlaPolicyVersionDetail).toHaveBeenCalledWith('2');
		expect(await within(confirmation()).findByText('Vigência: 01/11/2026')).toBeInTheDocument();
		expect(within(confirmation()).getByText('Data de corte: 01/12/2026 00:00')).toBeInTheDocument();
	});

	it('usa o detail da prop na confirmação e ativa com invalidateAll', async () => {
		const draft = makeVersion({ versionId: 1, versionNumber: 1, state: 'draft' });
		renderHistory({
			versions: [draft],
			detail: makeDetail({ id: '1', status: 'draft', effectiveAt: null, cutoffAt: null })
		});

		await fireEvent.click(screen.getByRole('button', { name: 'Ativar' }));

		expect(mocks.loadSlaPolicyVersionDetail).not.toHaveBeenCalled();
		expect(within(confirmation()).getByText('Vigência: —')).toBeInTheDocument();
		expect(within(confirmation()).getByText('Data de corte: —')).toBeInTheDocument();
		expect(
			within(confirmation()).getByText(
				'Vigência e data de corte são registradas pelo backend no momento da ativação.'
			)
		).toBeInTheDocument();
		expect(
			within(confirmation()).getByText(
				'A ativação torna esta versão vigente e marca a anterior como substituída. A versão é imutável.'
			)
		).toBeInTheDocument();

		await fireEvent.click(within(confirmation()).getByText('Confirmar ativação'));

		await waitFor(() => {
			expect(mocks.activateSlaPolicyVersion).toHaveBeenCalledWith('1', undefined);
		});
		expect(mocks.invalidateAll).toHaveBeenCalled();
	});

	it('reativa versão substituída exigindo justificativa registrada', async () => {
		const superseded = makeVersion({
			versionId: 3,
			versionNumber: 3,
			state: 'superseded',
			justification: 'Versão antiga fictícia',
			effectiveFrom: '2026-10-01',
			cutoverAt: '2026-11-01T00:00:00.000Z'
		});
		mocks.activateSlaPolicyVersion.mockResolvedValueOnce({
			ok: true,
			data: makeDetail({
				id: '3',
				versionNumber: 3,
				status: 'active',
				effectiveAt: '2026-12-10',
				cutoffAt: '2027-03-01'
			})
		});
		renderHistory({
			versions: [superseded],
			detail: makeDetail({
				id: '3',
				status: 'superseded',
				effectiveAt: '2026-10-01',
				cutoffAt: '2026-11-01'
			})
		});

		await fireEvent.click(screen.getByRole('button', { name: 'Reativar' }));
		const dialog = within(confirmation());
		expect(
			dialog.getByText(
				'A reativação torna esta versão vigente novamente e marca a anterior como substituída. O conteúdo dela não muda.'
			)
		).toBeInTheDocument();
		expect(
			dialog.getByText(
				'A vigência e a data de corte exibidas são da ativação anterior; novas datas serão registradas no momento da reativação.'
			)
		).toBeInTheDocument();

		const confirm = dialog.getByText('Confirmar reativação');
		expect(confirm).toBeDisabled();
		await fireEvent.input(screen.getByLabelText(/Justificativa da reativação/), {
			target: { value: '  Regressão no fluxo novo  ' }
		});
		expect(confirm).not.toBeDisabled();

		await fireEvent.click(confirm);
		await waitFor(() => {
			expect(mocks.activateSlaPolicyVersion).toHaveBeenCalledWith(
				'3',
				'  Regressão no fluxo novo  '
			);
		});
		expect(await screen.findByRole('region', { name: 'Versão reativada' })).toBeInTheDocument();
		expect(mocks.invalidateAll).toHaveBeenCalled();
	});

	it('mostra vigência e data de corte registradas pelo backend após ativação', async () => {
		mocks.activateSlaPolicyVersion.mockResolvedValueOnce({
			ok: true,
			data: makeDetail({
				id: '1',
				versionNumber: 1,
				status: 'active',
				effectiveAt: '2026-12-03',
				cutoffAt: '2027-02-01'
			})
		});
		renderHistory({ versions: [makeVersion({ state: 'draft' })] });

		await fireEvent.click(screen.getByRole('button', { name: 'Ativar' }));
		await waitFor(() => expect(mocks.loadSlaPolicyVersionDetail).toHaveBeenCalledWith('1'));
		await fireEvent.click(await within(confirmation()).findByText('Confirmar ativação'));

		const result = await screen.findByRole('region', { name: 'Versão ativada' });
		expect(within(result).getByText('Versão 1')).toBeInTheDocument();
		expect(
			within(result).getByText(/Vigência registrada: \d{2}\/\d{2}\/\d{4}/)
		).toBeInTheDocument();
		expect(
			within(result).getByText(/Data de corte registrada: \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/)
		).toBeInTheDocument();
		expect(result.closest('[aria-live="polite"]')).not.toBeNull();
		expect(mocks.invalidateAll).toHaveBeenCalled();

		await fireEvent.click(within(result).getByRole('button', { name: 'Fechar' }));
		expect(screen.queryByRole('region', { name: 'Versão ativada' })).not.toBeInTheDocument();
	});

	it.each([
		{
			status: 404,
			code: 'sla_policy_version_not_found',
			message: 'A versão selecionada não foi encontrada.'
		},
		{
			status: 409,
			code: 'sla_policy_version_immutable',
			message: 'Essa versão foi substituída e não pode ser ativada.'
		}
	])('mostra erro de ativação $status em aria-live polite', async (error) => {
		mocks.activateSlaPolicyVersion.mockResolvedValueOnce({ ok: false, error });
		renderHistory({ versions: [makeVersion({ state: 'draft' })] });

		await fireEvent.click(screen.getByRole('button', { name: 'Ativar' }));
		await waitFor(() => expect(mocks.loadSlaPolicyVersionDetail).toHaveBeenCalledWith('1'));
		await fireEvent.click(await within(confirmation()).findByText('Confirmar ativação'));

		const message = await within(confirmation()).findByText(error.message);
		expect(message.closest('[aria-live="polite"]')).not.toBeNull();
		expect(message.closest('[role="alert"]')).toBeNull();
		expect(mocks.invalidateAll).not.toHaveBeenCalled();
	});

	it('mostra erro de carga do histórico com Tentar novamente', async () => {
		renderHistory({
			versions: [],
			loadError: { message: 'Não foi possível carregar o histórico da política de SLA.' }
		});

		const message = screen.getByText('Não foi possível carregar o histórico da política de SLA.');
		expect(message.closest('[aria-live="polite"]')).not.toBeNull();

		await fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
		expect(mocks.invalidateAll).toHaveBeenCalled();
	});

	it('não oferece Ativar para versão que não é rascunho ou sem permissão', () => {
		const { unmount } = renderHistory({ versions: [makeVersion()] });
		expect(screen.queryByRole('button', { name: 'Ativar' })).not.toBeInTheDocument();
		unmount();

		renderHistory({ versions: [makeVersion({ state: 'draft' })], canEdit: false });
		expect(screen.queryByRole('button', { name: 'Ativar' })).not.toBeInTheDocument();
	});

	it('descarta o detalhe antigo quando outra versão é aberta antes da resposta', async () => {
		const pendingA = deferred<{ ok: true; data: SlaPolicyView }>();
		mocks.loadSlaPolicyVersionDetail
			.mockImplementationOnce(() => pendingA.promise)
			.mockResolvedValueOnce({
				ok: true,
				data: makeDetail({
					id: '2',
					versionNumber: 2,
					effectiveAt: '2026-10-01',
					cutoffAt: '2026-11-01'
				})
			});

		renderHistory({
			versions: [
				makeVersion({ state: 'draft' }),
				makeVersion({ versionId: 2, versionNumber: 2, state: 'draft' })
			]
		});
		const [activateA, activateB] = screen.getAllByRole('button', { name: 'Ativar' });

		await fireEvent.click(activateA);
		await waitFor(() => expect(mocks.loadSlaPolicyVersionDetail).toHaveBeenCalledWith('1'));
		await fireEvent.click(within(confirmation()).getByText('Cancelar'));

		await fireEvent.click(activateB);
		await waitFor(() => expect(mocks.loadSlaPolicyVersionDetail).toHaveBeenCalledWith('2'));
		expect(await within(confirmation()).findByText('Vigência: 01/10/2026')).toBeInTheDocument();

		await act(async () => {
			pendingA.resolve({
				ok: true,
				data: makeDetail({
					id: '1',
					versionNumber: 1,
					effectiveAt: '1999-01-01',
					cutoffAt: '1999-02-01'
				})
			});
		});

		expect(within(confirmation()).queryByText('Vigência: 01/01/1999')).not.toBeInTheDocument();
		expect(within(confirmation()).getByText('Versão: 2')).toBeInTheDocument();
		expect(within(confirmation()).getByText('Vigência: 01/10/2026')).toBeInTheDocument();

		await fireEvent.click(within(confirmation()).getByText('Confirmar ativação'));
		await waitFor(() =>
			expect(mocks.activateSlaPolicyVersion).toHaveBeenCalledWith('2', undefined)
		);
	});

	it('desabilita a confirmação enquanto o detalhe está carregando', async () => {
		const pending = deferred<{ ok: true; data: SlaPolicyView }>();
		mocks.loadSlaPolicyVersionDetail.mockImplementationOnce(() => pending.promise);
		renderHistory({ versions: [makeVersion({ versionId: 2, versionNumber: 2, state: 'draft' })] });

		await fireEvent.click(screen.getByRole('button', { name: 'Ativar' }));
		await waitFor(() => expect(mocks.loadSlaPolicyVersionDetail).toHaveBeenCalledWith('2'));

		// O conteúdo do dialog não é alcançável por getByRole no jsdom (dialog sem `open`).
		const loadingButton = within(confirmation()).getByText('Carregando…');
		expect(loadingButton).toBeDisabled();
		await fireEvent.click(loadingButton);
		expect(mocks.activateSlaPolicyVersion).not.toHaveBeenCalled();

		await act(async () => {
			pending.resolve({ ok: true, data: makeDetail({ id: '2', versionNumber: 2 }) });
		});

		const confirmButton = within(confirmation()).getByText('Confirmar ativação');
		expect(confirmButton).not.toBeDisabled();
	});

	it('limpa o resultado da ativação ao iniciar outra ativação', async () => {
		renderHistory({
			versions: [
				makeVersion({ state: 'draft' }),
				makeVersion({ versionId: 2, versionNumber: 2, state: 'draft' })
			]
		});
		const [, activateB] = screen.getAllByRole('button', { name: 'Ativar' });

		await fireEvent.click(activateB);
		await fireEvent.click(await within(confirmation()).findByText('Confirmar ativação'));
		expect(await screen.findByRole('region', { name: 'Versão ativada' })).toBeInTheDocument();

		await fireEvent.click(activateB);
		expect(screen.queryByRole('region', { name: 'Versão ativada' })).not.toBeInTheDocument();
		expect(within(confirmation()).getByText('Versão: 2')).toBeInTheDocument();
	});

	it('limpa o resultado da ativação ao trocar o filtro', async () => {
		renderHistory({ versions: [makeVersion({ state: 'draft' })] });

		await fireEvent.click(screen.getByRole('button', { name: 'Ativar' }));
		await fireEvent.click(await within(confirmation()).findByText('Confirmar ativação'));
		expect(await screen.findByRole('region', { name: 'Versão ativada' })).toBeInTheDocument();

		await fireEvent.click(screen.getByRole('button', { name: 'Abrir opções' }));
		await fireEvent.click(screen.getByRole('option', { name: 'Rascunho' }));

		expect(screen.queryByRole('region', { name: 'Versão ativada' })).not.toBeInTheDocument();
	});

	it('não exibe o contador quando total é zero ou pageInfo é nulo', () => {
		const { unmount } = renderHistory({ versions: [], pageInfo: null });
		expect(screen.queryByText(/Exibindo/)).not.toBeInTheDocument();
		expect(
			screen.getByText(/Nenhuma versão da política de SLA foi encontrada/)
		).toBeInTheDocument();
		unmount();

		renderHistory({
			versions: [],
			pageInfo: { page: 1, pageSize: 0, total: 0, totalPages: 0 }
		});
		expect(screen.queryByText(/Exibindo/)).not.toBeInTheDocument();
	});
});
