import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AppSidebar from './AppSidebar.svelte';
import type { SessionUser } from '$lib/types/auth';

const mocks = vi.hoisted(() => ({
	page: {
		data: {
			user: null as SessionUser | null,
			portalConfig: {
				platformName: 'MAAT fictício',
				statuses: [],
				assets: {
					faviconLightUrl: '/favicon-light.svg',
					faviconDarkUrl: '/favicon-dark.svg',
					logoLightUrl: '/logo-light.svg',
					logoDarkUrl: '/logo-dark.svg',
					logoUsePrimaryColor: false,
					avatarLightUrl: '/avatar-light.svg',
					avatarDarkUrl: '/avatar-dark.svg'
				}
			}
		},
		url: new URL('http://localhost/')
	},
	searchRequests: vi.fn(),
	goto: vi.fn(),
	afterNavigate: vi.fn(),
	getHomePath: vi.fn(),
	has: vi.fn(),
	hasAny: vi.fn(),
	can: vi.fn(),
	getThemeMode: vi.fn(() => 'light'),
	toggleTheme: vi.fn(),
	logoutNow: vi.fn()
}));

vi.mock('$app/state', () => ({ page: mocks.page }));

vi.mock('$app/navigation', () => ({
	goto: mocks.goto,
	afterNavigate: mocks.afterNavigate
}));

vi.mock('$app/paths', () => ({
	resolve: (route: string, params?: Record<string, string>) => {
		let path = route.replace(/\/\([^)]*\)/g, '');
		for (const [key, value] of Object.entries(params ?? {})) {
			path = path.replace(`[${key}]`, value);
		}
		return path || '/';
	}
}));

vi.mock('$lib/services/request.service', () => ({ searchRequests: mocks.searchRequests }));
vi.mock('$lib/services/access.service', () => ({
	getHomePath: mocks.getHomePath,
	has: mocks.has,
	hasAny: mocks.hasAny,
	can: mocks.can
}));
vi.mock('$lib/states/theme.svelte', () => ({
	getThemeMode: mocks.getThemeMode,
	toggleTheme: mocks.toggleTheme
}));
vi.mock('$lib/states/session-idle.svelte', () => ({
	sessionIdleState: { logoutNow: mocks.logoutNow }
}));
vi.mock('$lib/utils/api-assets', () => ({
	resolveApiAssetUrl: (url?: string | null) => url ?? ''
}));
vi.mock('$lib/components/NotificationBell.svelte', () => ({ default: () => null }));

const solicitante: SessionUser = {
	id: 'usuario-ficticio-1',
	name: 'Pessoa Fictícia',
	email: 'pessoa@exemplo.invalid',
	avatarUrl: null,
	profile: { id: '1', name: 'Solicitante', isRoot: false },
	isRoot: false,
	mustChangePassword: false,
	permissions: [{ key: 'request:track', custody: 'own' }]
};

const analista: SessionUser = {
	...solicitante,
	id: 'usuario-ficticio-2',
	profile: { id: '2', name: 'Analista', isRoot: false },
	permissions: [{ key: 'queue:read', custody: 'assigned' }]
};

const visualizador: SessionUser = {
	...solicitante,
	id: 'usuario-ficticio-3',
	profile: { id: '3', name: 'Visualizador', isRoot: false },
	permissions: []
};

const gestor: SessionUser = {
	...solicitante,
	id: 'usuario-ficticio-4',
	profile: { id: '4', name: 'Gestor', isRoot: false },
	permissions: [
		{ key: 'request:create', custody: 'own' },
		{ key: 'request:track', custody: 'own' },
		{ key: 'queue:read', custody: 'all' },
		{ key: 'reports:read', custody: 'global' },
		{ key: 'audit:read', custody: 'all' },
		{ key: 'user:read', custody: 'global' },
		{ key: 'profile:read', custody: 'global' },
		{ key: 'portal_setting:read', custody: 'global' }
	]
};

const emptyPage = { data: [], page: 1, pageSize: 5, total: 0, totalPages: 0 };

function hasPermission(user: SessionUser | null, key: string): boolean {
	return user?.permissions.some((permission) => permission.key === key) ?? false;
}

function canWithCustody(user: SessionUser | null, key: string, custody: string): boolean {
	return (
		user?.permissions.some(
			(permission) => permission.key === key && permission.custody === custody
		) ?? false
	);
}

function renderSidebar(
	user: SessionUser | null,
	pathname = '/acompanhar',
	homePath?: string,
	isNotificationCenterOpen = false
) {
	mocks.page.data.user = user;
	mocks.page.url = new URL(pathname, 'http://localhost');
	mocks.getHomePath.mockReturnValue(
		homePath ??
			(hasPermission(user, 'queue:read')
				? '/fila'
				: hasPermission(user, 'request:track')
					? '/acompanhar'
					: null)
	);

	render(AppSidebar, {
		props: {
			isOpen: false,
			onClose: vi.fn(),
			isNotificationCenterOpen,
			onToggleNotificationCenter: vi.fn()
		}
	});
}

function searchInput() {
	return screen.getByRole('searchbox', { name: 'Buscar solicitações' });
}

async function submitSearch(term: string) {
	await fireEvent.input(searchInput(), { target: { value: term } });
	await fireEvent.submit(screen.getByRole('search'));
}

beforeEach(() => {
	vi.clearAllMocks();
	mocks.goto.mockResolvedValue(undefined);
	mocks.getThemeMode.mockReturnValue('light');
	mocks.logoutNow.mockResolvedValue(undefined);
	mocks.has.mockImplementation((key: string, user: SessionUser | null) => hasPermission(user, key));
	mocks.hasAny.mockImplementation((keys: readonly string[], user: SessionUser | null) =>
		keys.some((key) => hasPermission(user, key))
	);
	mocks.can.mockImplementation((key: string, custody: string, user: SessionUser | null) =>
		canWithCustody(user, key, custody)
	);
});

describe('AppSidebar — Centro de Notificações', () => {
	it('marca a sidebar como fixada enquanto o Centro está aberto', () => {
		renderSidebar(solicitante, '/acompanhar', undefined, true);

		expect(document.querySelector('#app-sidebar')).toHaveClass('sidebar--pinned');
	});
});

describe('AppSidebar — identidade do Perfil', () => {
	it('exibe o nome real do Perfil da sessão autenticada', () => {
		renderSidebar(visualizador);

		expect(screen.getByText('Visualizador')).toBeInTheDocument();
	});

	it('mantém o nome e o perfil no nome acessível do link de usuário', () => {
		renderSidebar(visualizador);

		expect(screen.getByRole('link', { name: /Pessoa Fictícia/ })).toHaveTextContent('Visualizador');
	});
});

describe('AppSidebar — navegação por permissões', () => {
	it('mostra a CTA apenas para quem pode criar solicitação ou para visitantes', () => {
		renderSidebar(visualizador);
		expect(screen.queryByRole('link', { name: 'Nova Solicitação' })).not.toBeInTheDocument();

		renderSidebar(null);
		expect(screen.getAllByRole('link', { name: 'Nova Solicitação' }).length).toBeGreaterThan(0);

		renderSidebar({ ...solicitante, permissions: [{ key: 'request:create', custody: 'own' }] });
		expect(screen.getAllByRole('link', { name: 'Nova Solicitação' }).length).toBeGreaterThan(0);
	});

	it('mostra Perguntas frequentes e explica falta de permissões quando não há acesso administrativo', () => {
		renderSidebar(visualizador);

		expect(screen.getByRole('link', { name: 'Perguntas frequentes' })).toBeInTheDocument();
		expect(
			screen.getByText('Seu perfil não possui permissões de acesso. Fale com um administrador.')
		).toBeInTheDocument();
	});
	it('esconde a busca para autenticado sem acesso à fila nem ao acompanhamento', () => {
		renderSidebar(visualizador);

		expect(screen.queryByRole('search')).not.toBeInTheDocument();
	});

	it('exibe os itens dos perfis internos conforme as permissões', () => {
		renderSidebar(gestor, '/fila');

		for (const name of [
			'Acompanhamento',
			'Fila Centralizada',
			'Painel Gerencial',
			'Relatório de SLA',
			'Histórico de Logs',
			'Gerenciar Usuários',
			'Configurações'
		]) {
			expect(screen.getByRole('link', { name })).toBeInTheDocument();
		}
	});
});

describe('AppSidebar — rodapé', () => {
	it('agrupa perfil e sair na mesma linha e não repete o copyright do conteúdo', () => {
		renderSidebar(gestor);

		const userLink = screen.getByRole('link', { name: /Pessoa Fictícia/ });
		const logoutButton = screen.getByRole('button', { name: 'Sair' });

		expect(userLink.parentElement).toHaveClass('sidebar__user-row');
		expect(logoutButton.parentElement).toBe(userLink.parentElement);
		expect(screen.queryByText(/Todos os direitos reservados/)).not.toBeInTheDocument();
	});
});

describe('AppSidebar — tema', () => {
	it('mantém o controle de tema disponível na página de configurações', async () => {
		renderSidebar(gestor, '/configuracoes');

		const themeButton = screen.getByRole('button', { name: 'Ativar tema escuro' });

		await fireEvent.click(themeButton);

		expect(mocks.toggleTheme).toHaveBeenCalledTimes(1);
	});
});

describe('AppSidebar — busca global', () => {
	it.each([
		{
			id: 'C05-T01',
			retornar: false
		},
		{
			id: 'C05-T02',
			retornar: true
		}
	])(
		'$id: descarta resposta 404 de pesquisa iniciada em contexto anterior',
		async ({ retornar }) => {
			const resposta = {
				ok: false as const,
				error: {
					status: 404,
					retryable: false,
					message: 'Solicitação não encontrada.'
				}
			};

			let liberarResposta!: (value: typeof resposta) => void;

			const respostaPendente = new Promise<typeof resposta>((resolve) => {
				liberarResposta = resolve;
			});

			mocks.searchRequests.mockReturnValueOnce(respostaPendente);

			renderSidebar(solicitante, '/acompanhar');

			const chamadas = mocks.afterNavigate.mock.calls;
			const ultimaChamada = chamadas[chamadas.length - 1];

			expect(ultimaChamada).toBeDefined();

			const navegar = ultimaChamada[0];

			const submissao = submitSearch('MAAT-RF2A-AAA2');

			await waitFor(() => {
				expect(mocks.searchRequests).toHaveBeenCalledWith('MAAT-RF2A-AAA2');
				expect(screen.getByText(/Buscando/)).toBeInTheDocument();
			});

			expect(screen.queryByRole('alert')).not.toBeInTheDocument();

			function navegarPara(destino: string) {
				const origem = mocks.page.url;

				mocks.page.url = new URL(destino, 'http://localhost');

				navegar({
					from: { url: origem },
					to: { url: mocks.page.url },
					type: 'link',
					willUnload: false
				});
			}

			navegarPara('/solicitacao');

			if (retornar) {
				navegarPara('/acompanhar');
			}

			liberarResposta(resposta);

			await submissao;

			await waitFor(() => {
				expect(screen.queryByText(/Buscando/)).not.toBeInTheDocument();
			});

			expect(screen.queryByRole('alert')).not.toBeInTheDocument();

			expect(
				screen.queryByText(
					'Solicitação não localizada. Verifique o protocolo e o vínculo com sua conta.'
				)
			).not.toBeInTheDocument();

			expect(mocks.goto).not.toHaveBeenCalled();
		}
	);

	it('mostra alerta sem detalhes técnicos e repete a busca após falha transitória', async () => {
		mocks.searchRequests
			.mockResolvedValueOnce({
				ok: false,
				error: {
					status: 500,
					retryable: true,
					message: 'Não foi possível carregar as solicitações.'
				}
			})
			.mockResolvedValueOnce({ ok: true, data: emptyPage });

		renderSidebar(null);
		await submitSearch('pessoa@exemplo.invalid');

		const alert = await screen.findByRole('alert');
		expect(alert).toHaveTextContent('Não foi possível carregar as solicitações.');
		expect(alert).not.toHaveTextContent('500');

		await fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

		await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
		expect(mocks.searchRequests).toHaveBeenCalledTimes(2);
		expect(mocks.searchRequests).toHaveBeenLastCalledWith('pessoa@exemplo.invalid');
		expect(mocks.goto).toHaveBeenCalledWith('/acompanhar?email=pessoa%40exemplo.invalid');
	});

	it.each(['MAAT-RF2A-AAA2', 'MAAT-RF2A-AAA3'])(
		'apresenta feedback uniforme para protocolo indisponível na Home: %s',
		async (protocol) => {
			mocks.searchRequests.mockResolvedValueOnce({
				ok: false,
				error: { status: 404, retryable: false, message: 'Solicitação não encontrada.' }
			});

			renderSidebar(solicitante);
			await submitSearch(protocol);

			expect(await screen.findByRole('alert')).toHaveTextContent(
				'Solicitação não localizada. Verifique o protocolo e o vínculo com sua conta.'
			);
			expect(mocks.goto).not.toHaveBeenCalled();
			expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();

			mocks.searchRequests.mockResolvedValueOnce({ ok: true, data: { protocol } });
			await submitSearch(protocol);

			await waitFor(() => expect(mocks.goto).toHaveBeenCalledWith(`/acompanhar/${protocol}`));
			expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		}
	);

	it('preserva o feedback original fora da Home', async () => {
		mocks.searchRequests.mockResolvedValueOnce({
			ok: false,
			error: { status: 404, retryable: false, message: 'Solicitação não encontrada.' }
		});

		renderSidebar(solicitante, '/solicitacao');
		await submitSearch('MAAT-RF2A-AAA2');

		expect(await screen.findByRole('alert')).toHaveTextContent('Solicitação não encontrada.');
		expect(screen.getByRole('alert')).not.toHaveTextContent('vínculo');
	});

	it('preserva o feedback original quando a Home oficial pertence a outro contexto', async () => {
		mocks.searchRequests.mockResolvedValueOnce({
			ok: false,
			error: { status: 404, retryable: false, message: 'Solicitação não encontrada.' }
		});

		renderSidebar(solicitante, '/acompanhar', '/dashboard');

		await submitSearch('MAAT-RF2A-AAA2');

		expect(await screen.findByRole('alert')).toHaveTextContent('Solicitação não encontrada.');
		expect(screen.getByRole('alert')).not.toHaveTextContent('vínculo');
	});

	it('preserva o feedback da pesquisa anônima', async () => {
		mocks.searchRequests.mockResolvedValueOnce({
			ok: false,
			error: { status: 404, retryable: false, message: 'Solicitação não encontrada.' }
		});

		renderSidebar(null);
		await submitSearch('MAAT-RF2A-AAA2');

		expect(await screen.findByRole('alert')).toHaveTextContent('Solicitação não encontrada.');
		expect(screen.getByRole('alert')).not.toHaveTextContent('vínculo');
	});

	it('preserva o feedback da pesquisa por e-mail', async () => {
		mocks.searchRequests.mockResolvedValueOnce({
			ok: false,
			error: { status: 404, retryable: false, message: 'Feedback original.' }
		});

		renderSidebar(solicitante);
		await submitSearch('pessoa@exemplo.invalid');

		expect(await screen.findByRole('alert')).toHaveTextContent('Feedback original.');
	});

	it.each([401, 403, 429, 500])('preserva o tratamento original do HTTP %s', async (status) => {
		mocks.searchRequests.mockResolvedValueOnce({
			ok: false,
			error: {
				status,
				retryable: status === 500,
				message: 'Feedback original.'
			}
		});

		renderSidebar(solicitante);
		await submitSearch('MAAT-RF2A-AAA2');

		expect(await screen.findByRole('alert')).toHaveTextContent('Feedback original.');
		expect(mocks.goto).not.toHaveBeenCalled();

		const retry = screen.queryByRole('button', { name: 'Tentar novamente' });

		if (status === 500) {
			expect(retry).toBeInTheDocument();
		} else {
			expect(retry).not.toBeInTheDocument();
		}
	});

	it('não oferece retry para erro de validação', async () => {
		mocks.searchRequests.mockResolvedValueOnce({
			ok: false,
			error: { retryable: false, message: 'Informe um protocolo ou e-mail válido.' }
		});

		renderSidebar(null);
		await submitSearch('sem-formato');

		expect(await screen.findByRole('alert')).toHaveTextContent(
			'Informe um protocolo ou e-mail válido.'
		);
		expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
	});

	it('mostra carregamento sem desabilitar o campo de busca', async () => {
		let resolveSearch!: (value: unknown) => void;
		mocks.searchRequests.mockReturnValueOnce(
			new Promise((resolve) => {
				resolveSearch = resolve;
			})
		);

		renderSidebar(null);
		const input = searchInput();
		input.focus();
		await submitSearch('pessoa@exemplo.invalid');

		expect(await screen.findByRole('status')).toHaveTextContent('Buscando…');
		expect(input).not.toBeDisabled();
		expect(document.activeElement).toBe(input);

		resolveSearch({ ok: true, data: emptyPage });
		await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
	});

	it('perfis internos navegam para a fila sem usar a busca pública', async () => {
		renderSidebar(analista, '/fila');
		await submitSearch('termo interno');

		expect(mocks.searchRequests).not.toHaveBeenCalled();
		expect(mocks.goto).toHaveBeenCalledWith('/fila?search=termo+interno');
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});
});
