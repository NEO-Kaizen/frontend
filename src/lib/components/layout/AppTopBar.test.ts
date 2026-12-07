import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AppTopBar from './AppTopBar.svelte';
import { overwriteGetLocale } from '$lib/paraglide/runtime.js';
import type { SessionUser } from '$lib/types/auth';

// Fixa o idioma padrão do produto nos testes, independente do navigator.language
// do ambiente (jsdom usa en-US por padrão).
overwriteGetLocale(() => 'pt-BR');

afterEach(() => {
	overwriteGetLocale(() => 'pt-BR');
});

const mocks = vi.hoisted(() => ({
	page: {
		data: {
			user: null as SessionUser | null,
			locale: 'pt-BR' as 'pt-BR' | 'en-US',
			portalConfig: {
				platformName: 'MAAT fictício',
				statuses: [],
				assets: {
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
	hasAny: vi.fn(() => false),
	can: vi.fn(() => false),
	getThemeMode: vi.fn(() => 'light'),
	toggleTheme: vi.fn()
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
	hasAny: mocks.hasAny,
	can: mocks.can
}));
vi.mock('$lib/states/theme.svelte', () => ({
	getThemeMode: mocks.getThemeMode,
	toggleTheme: mocks.toggleTheme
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
	profile: { id: '3', name: 'Visualizador', isRoot: false }
};

const emptyPage = { data: [], page: 1, pageSize: 5, total: 0, totalPages: 0 };

function renderTopBar(
	user: SessionUser | null,
	canSearchQueue = false,
	canTrack = false,
	pathname = '/acompanhar',
	homePath?: string,
	locale: 'pt-BR' | 'en-US' = 'pt-BR'
) {
	mocks.page.data.user = user;
	mocks.page.data.locale = locale;
	mocks.page.url = new URL(pathname, 'http://localhost');
	mocks.hasAny.mockReturnValue(canSearchQueue);
	mocks.can.mockReturnValue(canTrack);
	mocks.getHomePath.mockReturnValue(
		homePath ?? (canSearchQueue ? '/fila' : canTrack ? '/acompanhar' : null)
	);

	render(AppTopBar, {
		props: {
			onMenu: vi.fn(),
			showMenu: false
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

describe('AppTopBar — identidade do Perfil', () => {
	it('exibe o nome real do Perfil da sessão autenticada', () => {
		renderTopBar(visualizador);

		expect(screen.getByText('Visualizador')).toBeInTheDocument();
	});

	it('inclui o nome do usuário no aria-label do link de perfil', () => {
		renderTopBar(analista, true);

		expect(screen.getByRole('link', { name: 'Abrir perfil de Pessoa Fictícia' })).toHaveAttribute(
			'href',
			'/perfil'
		);
	});
});

describe('AppTopBar — idioma', () => {
	it('renderiza os textos do layout em en-US quando o locale vem do SSR', () => {
		overwriteGetLocale(() => 'en-US');
		renderTopBar(analista, true, false, '/fila', '/fila', 'en-US');

		expect(screen.getByRole('searchbox', { name: 'Search requests' })).toBeInTheDocument();
		expect(screen.getByRole('link', { name: 'Open profile for Pessoa Fictícia' })).toHaveAttribute(
			'href',
			'/perfil'
		);
		expect(screen.getByRole('combobox', { name: 'Language' })).toHaveValue('en-US');
	});
});

describe('AppTopBar — busca global', () => {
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

			renderTopBar(solicitante, false, true, '/acompanhar');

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

	beforeEach(() => {
		vi.clearAllMocks();
		mocks.goto.mockResolvedValue(undefined);
		mocks.getThemeMode.mockReturnValue('light');
	});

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

		renderTopBar(null);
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

			renderTopBar(solicitante, false, true);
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

		renderTopBar(solicitante, false, true, '/solicitacao');
		await submitSearch('MAAT-RF2A-AAA2');

		expect(await screen.findByRole('alert')).toHaveTextContent('Solicitação não encontrada.');
		expect(screen.getByRole('alert')).not.toHaveTextContent('vínculo');
	});

	it('preserva o feedback original quando a Home oficial pertence a outro contexto', async () => {
		mocks.searchRequests.mockResolvedValueOnce({
			ok: false,
			error: { status: 404, retryable: false, message: 'Solicitação não encontrada.' }
		});

		renderTopBar(solicitante, false, true, '/acompanhar', '/dashboard');

		await submitSearch('MAAT-RF2A-AAA2');

		expect(await screen.findByRole('alert')).toHaveTextContent('Solicitação não encontrada.');
		expect(screen.getByRole('alert')).not.toHaveTextContent('vínculo');
	});

	it('preserva o feedback da pesquisa anônima', async () => {
		mocks.searchRequests.mockResolvedValueOnce({
			ok: false,
			error: { status: 404, retryable: false, message: 'Solicitação não encontrada.' }
		});

		renderTopBar(null);
		await submitSearch('MAAT-RF2A-AAA2');

		expect(await screen.findByRole('alert')).toHaveTextContent('Solicitação não encontrada.');
		expect(screen.getByRole('alert')).not.toHaveTextContent('vínculo');
	});

	it('preserva o feedback da pesquisa por e-mail', async () => {
		mocks.searchRequests.mockResolvedValueOnce({
			ok: false,
			error: { status: 404, retryable: false, message: 'Feedback original.' }
		});

		renderTopBar(solicitante, false, true);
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

		renderTopBar(solicitante, false, true);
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

		renderTopBar(null);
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

		renderTopBar(null);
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
		renderTopBar(analista, true);
		await submitSearch('termo interno');

		expect(mocks.searchRequests).not.toHaveBeenCalled();
		expect(mocks.goto).toHaveBeenCalledWith('/fila?search=termo+interno');
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('esconde a busca para autenticado sem acesso à fila nem ao acompanhamento', async () => {
		renderTopBar({ ...solicitante, permissions: [] }, false, false);

		expect(screen.queryByRole('search')).not.toBeInTheDocument();
	});
});
