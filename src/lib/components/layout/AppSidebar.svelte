<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount, tick } from 'svelte';
	import AssetImage from '$lib/components/AssetImage.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import NotificationBell from '$lib/components/NotificationBell.svelte';
	import { can, getHomePath, has, hasAny } from '$lib/services/access.service';
	import {
		PORTAL_ACCESS_KEYS,
		QUEUE_SEARCH_KEYS,
		SLA_POLICY_ACCESS_KEYS
	} from '$lib/types/permission';
	import { searchRequests } from '$lib/services/request.service';
	import { getThemeMode, toggleTheme } from '$lib/states/theme.svelte';
	import { sessionIdleState } from '$lib/states/session-idle.svelte';
	import type { IconName } from '$lib/types/icons';
	import { resolveApiAssetUrl } from '$lib/utils/api-assets';
	import { getFocusableElements, trapFocus } from '$lib/utils/focus-trap';
	import { profileDisplayName } from '$lib/utils/profile-labels';
	import { isProtocol } from '$lib/utils/validations';

	interface Props {
		isOpen?: boolean;
		isInert?: boolean;
		onClose?: () => void;
		isNotificationCenterOpen?: boolean;
		onToggleNotificationCenter?: () => void;
	}

	let {
		isOpen = false,
		isInert = false,
		onClose,
		isNotificationCenterOpen = false,
		onToggleNotificationCenter
	}: Props = $props();

	let sidebarElement = $state<HTMLElement | null>(null);
	let closeButton = $state<HTMLButtonElement | null>(null);

	type NavHref = ReturnType<typeof resolve>;

	interface NavItem {
		name: string;
		icon: IconName;
		href: NavHref;
		exact?: boolean;
	}

	const PUBLIC_HOME_PATH = resolve('/');
	const NEW_REQUEST_PATH = resolve('/(public)/solicitacao');
	const TRACKING_PATH = resolve('/(public)/acompanhar');
	const FAQ_PATH = resolve('/(public)/perguntas-frequentes');
	const QUEUE_PATH = resolve('/(admin)/fila');
	const DASHBOARD_PATH = resolve('/(admin)/dashboard');
	const SLA_REPORT_PATH = resolve('/(admin)/relatorios/sla');
	const LOGS_PATH = resolve('/(admin)/historico-de-logs');
	const USERS_PATH = resolve('/(admin)/usuarios');
	const SETTINGS_PATH = resolve('/(admin)/configuracoes');
	const LOGIN_PATH = resolve('/(public)/login');
	const PROFILE_PATH = resolve('/(app)/perfil');

	const currentUser = $derived(page.data.user);
	const appConfig = $derived(page.data.portalConfig);
	// A home segue a prioridade de permissões do access service (fila, dashboard,
	// usuários, logs, configurações, acompanhamento) e cai no portal público.
	// Usuário autenticado volta para a home pelo logo; o item "Portal" fica só
	// para visitantes, evitando dois itens ativos com o mesmo destino.
	const homeHref = $derived<NavHref>((getHomePath(currentUser) ?? PUBLIC_HOME_PATH) as NavHref);
	const canSearchQueue = $derived(has('queue:read', currentUser));
	const canSearch = $derived(
		!currentUser ||
			hasAny(QUEUE_SEARCH_KEYS, currentUser) ||
			can('request:track', 'own', currentUser)
	);
	const canCreateRequest = $derived(!currentUser || has('request:create', currentUser));
	const userAvatarUrl = $derived(resolveApiAssetUrl(currentUser?.avatarUrl));
	const profileLabel = $derived(currentUser ? profileDisplayName(currentUser.profile) : '');
	const isOwnTrackingHome = $derived(
		currentUser != null &&
			!hasAny(QUEUE_SEARCH_KEYS, currentUser) &&
			can('request:track', 'own', currentUser) &&
			getHomePath(currentUser) === TRACKING_PATH &&
			page.url.pathname === TRACKING_PATH
	);

	// `isMounted` evita divergência de hidratação: no SSR o modo é sempre o
	// claro; no cliente o valor real vem do localStorage/sistema.
	let isMounted = $state(false);
	onMount(() => {
		isMounted = true;
	});
	const isDarkTheme = $derived(isMounted && getThemeMode() === 'dark');

	const navItems = $derived.by((): NavItem[] => {
		const items: NavItem[] = [];

		if (!currentUser) {
			items.push({ name: 'Portal', icon: 'home', href: PUBLIC_HOME_PATH, exact: true });
		}

		if (has('request:track', currentUser)) {
			items.push({ name: 'Acompanhamento', icon: 'search', href: TRACKING_PATH });
		}

		if (has('queue:read', currentUser)) {
			items.push({ name: 'Fila Centralizada', icon: 'centralQueue', href: QUEUE_PATH });
		}

		if (has('reports:read', currentUser)) {
			items.push({ name: 'Painel Gerencial', icon: 'queueChart', href: DASHBOARD_PATH });
			items.push({ name: 'Relatório de SLA', icon: 'schedule', href: SLA_REPORT_PATH });
		}

		if (has('audit:read', currentUser)) {
			items.push({ name: 'Histórico de Logs', icon: 'history', href: LOGS_PATH });
		}

		if (hasAny(['user:read', 'profile:read'], currentUser)) {
			items.push({ name: 'Gerenciar Usuários', icon: 'manageUsers', href: USERS_PATH });
		}

		if (hasAny([...PORTAL_ACCESS_KEYS, ...SLA_POLICY_ACCESS_KEYS], currentUser)) {
			items.push({ name: 'Configurações', icon: 'settings', href: SETTINGS_PATH });
		}

		items.push({ name: 'Perguntas frequentes', icon: 'help', href: FAQ_PATH });

		return items;
	});

	function isItemActive(item: NavItem, pathname: string): boolean {
		if (item.exact) return pathname === item.href;
		return pathname === item.href || pathname.startsWith(`${item.href}/`);
	}

	let isLoggingOut = $state(false);
	let isSearching = $state(false);

	type SearchFeedback = {
		message: string;
		canRetry: boolean;
		contextual?: boolean;
	};

	let searchError = $state<SearchFeedback | null>(null);
	let searchContextGeneration = 0;
	let previousSearchContext: string | null = null;

	function invalidateContextualFeedback() {
		searchContextGeneration += 1;

		if (searchError?.contextual) {
			searchError = null;
		}
	}

	afterNavigate(({ from, to }) => {
		if (from?.url.pathname !== to?.url.pathname) {
			invalidateContextualFeedback();
		}
	});

	$effect(() => {
		const context = isOwnTrackingHome ? String(currentUser?.id) : null;

		if (context !== previousSearchContext) {
			previousSearchContext = context;
			invalidateContextualFeedback();
		}
	});

	let searchForm = $state<HTMLFormElement | null>(null);

	function retrySearch() {
		searchForm?.requestSubmit();
	}

	// `href` garante reação a qualquer navegação, inclusive quando `search`
	// deixa de existir na URL. O `$derived` é gravável: a digitação mantém um
	// valor temporário até a URL mudar e o campo ser ressincronizado.
	let searchTerm = $derived.by(() => {
		const currentUrl = new URL(page.url.href);
		return currentUrl.searchParams.get('search') ?? '';
	});

	async function handleSearch(event: SubmitEvent) {
		event.preventDefault();

		const value = searchTerm.trim();
		if (!value || isSearching) return;

		isSearching = true;
		searchError = null;

		try {
			if (canSearchQueue) {
				const searchParams = new URLSearchParams({ search: value });

				// Plugin não aceita query string após resolve() (eslint-plugin-svelte#1327);
				// a navegação é validada em runtime pelo SvelteKit.
				// eslint-disable-next-line svelte/no-navigation-without-resolve
				await goto(`${QUEUE_PATH}?${searchParams.toString()}`);
				onClose?.();
				return;
			}

			const ownTrackingSearch = isOwnTrackingHome && isProtocol(value);
			const searchUserId = currentUser?.id;
			const searchGeneration = searchContextGeneration;
			const result = await searchRequests(value);

			if (
				ownTrackingSearch &&
				(!isOwnTrackingHome ||
					currentUser?.id !== searchUserId ||
					searchGeneration !== searchContextGeneration)
			) {
				return;
			}

			if (!result.ok) {
				const isOwnTrackingNotFound =
					ownTrackingSearch &&
					isOwnTrackingHome &&
					currentUser?.id === searchUserId &&
					result.error.status === 404;

				searchError = {
					message: isOwnTrackingNotFound
						? 'Solicitação não localizada. Verifique o protocolo e o vínculo com sua conta.'
						: result.error.message,
					canRetry: isOwnTrackingNotFound ? false : (result.error.retryable ?? false),
					contextual: isOwnTrackingNotFound
				};
				return;
			}

			if ('protocol' in result.data) {
				await goto(
					resolve('/(public)/acompanhar/[protocolo]', {
						protocolo: result.data.protocol
					})
				);
				onClose?.();
				return;
			}

			const searchParams = new URLSearchParams({ email: value });

			// eslint-disable-next-line svelte/no-navigation-without-resolve
			await goto(`${TRACKING_PATH}?${searchParams.toString()}`);
			onClose?.();
		} catch {
			searchError = {
				message: 'Não foi possível concluir a busca. Tente novamente.',
				canRetry: true
			};
		} finally {
			isSearching = false;
		}
	}

	async function handleLogout() {
		if (isLoggingOut) return;

		onClose?.();
		isLoggingOut = true;

		try {
			// Fluxo único de logout: o estado de sessão limpa rascunho, fecha o
			// SSE, propaga para as outras abas e aguarda a API antes de navegar.
			await sessionIdleState.logoutNow();
		} finally {
			isLoggingOut = false;
		}
	}

	function handleTrapKeydown(event: KeyboardEvent) {
		if (!isOpen) return;

		trapFocus(event, sidebarElement);
	}

	$effect(() => {
		if (!isOpen) return;

		void tick().then(() => {
			if (!isOpen) return;

			const elements = getFocusableElements(sidebarElement);
			const target =
				closeButton && closeButton.getClientRects().length > 0 ? closeButton : elements[0];

			target?.focus();
		});
	});
</script>

<svelte:window onkeydown={handleTrapKeydown} />

<aside
	id="app-sidebar"
	class="sidebar"
	class:open={isOpen}
	class:sidebar--pinned={isNotificationCenterOpen}
	aria-label="Navegação principal"
	inert={isInert}
	bind:this={sidebarElement}
>
	<div class="sidebar__header">
		<div class="sidebar__brand-row">
			<a
				class="sidebar__brand"
				href={homeHref}
				onclick={onClose}
				aria-label={`${appConfig.platformName} Flow — início`}
			>
				<span class="sidebar__logo-collapsed">
					<AssetImage
						lightSrc={appConfig.assets.faviconLightUrl}
						darkSrc={appConfig.assets.faviconDarkUrl}
						alt={appConfig.platformName}
						tint
						width={32}
						height={32}
					/>
				</span>
				<span class="sidebar__logo-expanded">
					<AssetImage
						lightSrc={appConfig.assets.logoLightUrl}
						darkSrc={appConfig.assets.logoDarkUrl}
						alt={appConfig.platformName}
						tint={appConfig.assets.logoUsePrimaryColor}
						width={116}
						height={35}
					/>
				</span>
			</a>

			<button
				class="sidebar__close"
				type="button"
				aria-label="Fechar menu"
				bind:this={closeButton}
				onclick={onClose}
			>
				<Icon iconName="close" iconSize="md" />
			</button>
		</div>
	</div>

	{#if canSearch}
		<form
			class="sidebar__search"
			role="search"
			aria-busy={isSearching}
			bind:this={searchForm}
			onsubmit={handleSearch}
		>
			<button
				class="sidebar__search-button"
				type="submit"
				aria-label="Buscar solicitações"
				disabled={isSearching}
			>
				<Icon iconName="search" iconSize="md" />
			</button>
			<input
				class="sidebar__search-input"
				type="search"
				name="sidebar-search"
				placeholder="Buscar solicitações..."
				aria-label="Buscar solicitações"
				bind:value={searchTerm}
			/>
		</form>
		{#if isSearching}
			<p class="sidebar__search-feedback" role="status" aria-live="polite">Buscando…</p>
		{:else if searchError}
			<div class="sidebar__search-feedback sidebar__search-feedback--error" role="alert">
				<span>{searchError.message}</span>

				{#if searchError.canRetry}
					<button type="button" onclick={retrySearch}> Tentar novamente </button>
				{/if}
			</div>
		{/if}
	{/if}

	{#if canCreateRequest}
		<a class="sidebar__cta" href={NEW_REQUEST_PATH} onclick={onClose}>
			<span class="sidebar__icon-slot">
				<Icon iconName="addCircle" iconSize="md" />
			</span>
			<span class="sidebar__cta-label">Nova Solicitação</span>
		</a>
	{/if}

	<div class="sidebar__divider"></div>

	{#if navItems.length > 0}
		<p class="sidebar__section-label">{currentUser ? 'Navegação' : 'Solicitações'}</p>
		<nav class="sidebar__nav" aria-label="Menu">
			{#each navItems as item (item.name)}
				{@const active = isItemActive(item, page.url.pathname)}
				<a
					class="sidebar__item"
					class:active
					href={item.href}
					aria-current={active ? 'page' : undefined}
					onclick={onClose}
				>
					<span class="sidebar__icon-slot">
						<Icon iconName={item.icon} iconSize="md" />
					</span>
					<span class="sidebar__item-label">{item.name}</span>
				</a>
			{/each}
		</nav>
		{#if !currentUser}
			<p class="sidebar__hint">Busque solicitações ou inicie uma nova solicitação.</p>
		{:else if !canSearch && !canCreateRequest && navItems.every((item) => item.href === FAQ_PATH)}
			<p class="sidebar__hint">
				Seu perfil não possui permissões de acesso. Fale com um administrador.
			</p>
		{/if}
	{/if}

	<div class="sidebar__footer">
		<div class="sidebar__divider"></div>

		<div class="sidebar__utilities">
			{#if currentUser}
				<NotificationBell
					userId={currentUser.id}
					isCenterOpen={isNotificationCenterOpen}
					onToggle={onToggleNotificationCenter}
				/>
			{/if}

			<button
				class="sidebar__utility"
				type="button"
				aria-label={isDarkTheme ? 'Ativar tema claro' : 'Ativar tema escuro'}
				title={isDarkTheme ? 'Ativar tema claro' : 'Ativar tema escuro'}
				onclick={toggleTheme}
			>
				<span class="sidebar__icon-slot">
					<Icon iconName={isDarkTheme ? 'lightMode' : 'darkMode'} iconSize="md" />
				</span>
				<span class="sidebar__utility-label">
					{isDarkTheme ? 'Tema claro' : 'Tema escuro'}
				</span>
			</button>
		</div>

		{#if currentUser}
			<div class="sidebar__user-row">
				<a class="sidebar__user" href={PROFILE_PATH} onclick={onClose} title="Meus dados">
					<span class="sidebar__icon-slot">
						<span class="sidebar__avatar">
							{#if userAvatarUrl}
								<img src={userAvatarUrl} alt={`Foto de perfil de ${currentUser.name}`} />
							{:else}
								<AssetImage
									lightSrc={appConfig.assets.avatarLightUrl}
									darkSrc={appConfig.assets.avatarDarkUrl}
									alt="Imagem de perfil padrão"
									width="100%"
									height="100%"
								/>
							{/if}
						</span>
					</span>
					<span class="sidebar__user-text">
						<span class="sidebar__user-name">{currentUser.name}</span>
						<span class="sidebar__user-role">{profileLabel}</span>
					</span>
				</a>

				<button
					class="sidebar__logout"
					type="button"
					aria-label="Sair"
					title="Sair"
					disabled={isLoggingOut}
					aria-busy={isLoggingOut}
					onclick={handleLogout}
				>
					<Icon iconName="logout" iconSize="md" />
				</button>
			</div>
		{:else}
			<a class="sidebar__admin-access" href={LOGIN_PATH} onclick={onClose}>
				<span class="sidebar__icon-slot">
					<Icon iconName="adminPanel" iconSize="md" />
				</span>
				<span class="sidebar__admin-access-label">Acesso Administrativo</span>
			</a>
		{/if}
	</div>
</aside>

{#if isOpen}
	<button class="sidebar__backdrop" type="button" aria-label="Fechar menu" onclick={onClose}
	></button>
{/if}

<style>
	.sidebar {
		position: sticky;
		top: 0;

		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);

		width: var(--sidebar-width-expanded);
		height: 100dvh;
		flex-shrink: 0;

		padding: var(--spacing-lg);

		background-color: var(--white);
		color: var(--text-color-primary);
		border-right: var(--border-default);

		overflow-x: hidden;
		overflow-y: auto;
		/* A rolagem por wheel/teclado continua disponível como fallback em
		   viewports muito baixos, mas sem exibir a barra nativa na lateral. */
		scrollbar-width: none;
		-ms-overflow-style: none;
	}

	.sidebar::-webkit-scrollbar {
		display: none;
	}

	:global([data-theme='dark']) .sidebar {
		background-color: var(--background-color);
	}

	/* Cabeçalho */
	.sidebar__header {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
	}

	.sidebar__brand-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--spacing-sm);
		min-height: 36px;
	}

	.sidebar__brand {
		display: flex;
		align-items: center;
		flex: 1;
		min-width: 0;
		min-height: 36px;

		border-radius: var(--radius-sm);
		color: inherit;
		text-decoration: none;
	}

	.sidebar__brand:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.sidebar__logo-collapsed {
		display: none;
	}

	.sidebar__logo-expanded {
		display: inline-flex;
		align-items: center;
	}

	/* A logo oficial usa `--primary-color` no tema claro; no escuro fica branca
	   como nas referências. */
	.sidebar :global(.asset-tint) {
		background-color: var(--primary-color);
	}

	:global([data-theme='dark']) .sidebar :global(.asset-tint) {
		background-color: var(--on-dark);
	}

	/* Busca */
	.sidebar__search {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);

		height: 40px;
		padding-inline: var(--spacing-sm);

		border: var(--border-default);
		border-radius: var(--radius-sm);
		background-color: var(--white);

		transition: var(--transition-default);
	}

	:global([data-theme='dark']) .sidebar__search {
		background-color: var(--surface);
	}

	.sidebar__search:focus-within {
		border-color: var(--secondary-color);
	}

	.sidebar__search-button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;

		width: 24px;
		height: 24px;
		padding: 0;

		border: none;
		background: none;
		color: var(--text-color-secondary);

		cursor: pointer;
		transition: var(--transition-default);
	}

	.sidebar__search-button:hover:not(:disabled) {
		color: var(--primary-color);
	}

	.sidebar__search-button:disabled {
		cursor: not-allowed;
		opacity: 0.6;
	}

	.sidebar__search-input {
		flex: 1;
		min-width: 0;

		border: none;
		background: none;
		outline: none;

		color: var(--text-color-primary);
		font: var(--paragrafo);
		font-size: 14px;
	}

	.sidebar__search-input::placeholder {
		color: var(--text-color-secondary);
	}

	.sidebar__search-feedback {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
		padding: var(--spacing-sm);
		font-size: 12px;
		color: var(--text-color-secondary);
	}

	.sidebar__search-feedback--error {
		color: var(--status-red);
	}

	.sidebar__search-feedback button {
		align-self: flex-start;
		padding: 0;
		border: none;
		background: none;
		color: inherit;
		font: inherit;
		font-weight: 600;
		text-decoration: underline;
		cursor: pointer;
	}

	.sidebar__search-feedback button:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 3px;
	}

	/* Ícones: o slot mantém o mesmo ponto de ancoragem nos estados recolhido e
	   expandido para que os ícones não se desloquem durante a expansão. */
	.sidebar__icon-slot,
	.sidebar__utilities :global(.notification-bell__icon) {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
	}

	/* CTA principal */
	.sidebar__cta {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--spacing-sm);

		height: 40px;
		padding-inline: var(--spacing-md);

		border-radius: var(--radius-sm);
		background-color: var(--primary-color);
		color: var(--on-primary);

		font: var(--button);
		font-size: 15px;
		text-decoration: none;

		transition: var(--transition-default);
	}

	.sidebar__cta:hover,
	.sidebar__cta:focus-visible {
		filter: brightness(1.08);
	}

	.sidebar__cta:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.sidebar__divider {
		flex-shrink: 0;
		height: 1px;
		background-color: var(--white-gray);
	}

	.sidebar__section-label {
		font: var(--label);
		font-size: 13px;
		line-height: 1.4;
		color: var(--text-color-secondary);
	}

	.sidebar__nav {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
	}

	.sidebar__hint {
		font: var(--paragrafo);
		font-size: 13px;
		line-height: 1.5;
		color: var(--text-color-secondary);
	}

	.sidebar__item {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);

		width: 100%;
		height: 40px;
		padding: 0 var(--spacing-md);

		border: none;
		border-radius: var(--radius-sm);
		background: none;

		color: var(--text-color-primary);
		font: var(--paragrafo);
		font-size: 15px;
		font-weight: 500;
		text-align: left;
		text-decoration: none;

		cursor: pointer;
		transition: var(--transition-default);
	}

	.sidebar__item:hover,
	.sidebar__item:focus-visible {
		background-color: var(--tint);
		color: var(--primary-color);
	}

	.sidebar__item:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.sidebar__item.active {
		background-color: var(--primary-color);
		color: var(--on-primary);
	}

	.sidebar__item:disabled {
		cursor: not-allowed;
		opacity: 0.6;
	}

	/* Rótulos de linha única: nunca quebram e não encolhem, evitando reflow
	   enquanto a largura da sidebar anima. */
	.sidebar__cta-label,
	.sidebar__item-label,
	.sidebar__utility-label,
	.sidebar__admin-access-label,
	.sidebar__utilities :global(.notification-bell__label) {
		flex: 0 0 auto;
		white-space: nowrap;
		transition: opacity 0.15s ease-in-out;
	}

	/* Rodapé */
	.sidebar__footer {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		margin-top: auto;
	}

	.sidebar__utilities {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
	}

	.sidebar__utility,
	.sidebar__utilities :global(.notification-bell) {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);

		width: 100%;
		height: 40px;
		padding: 0 var(--spacing-md);

		border: none;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--text-color-secondary);

		font: var(--paragrafo);
		font-size: 14px;
		text-align: left;

		cursor: pointer;
		transition: var(--transition-default);
	}

	.sidebar__utility:hover:not(:disabled),
	.sidebar__utility:focus-visible,
	.sidebar__utilities :global(.notification-bell):hover,
	.sidebar__utilities :global(.notification-bell):focus-visible {
		background-color: var(--tint);
		color: var(--primary-color);
	}

	.sidebar__utility:focus-visible,
	.sidebar__utilities :global(.notification-bell):focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.sidebar__utility:disabled {
		cursor: default;
		opacity: 0.55;
	}

	.sidebar__user-row {
		display: flex;
		align-items: center;
		gap: var(--spacing-xs);
		width: 100%;
		height: 40px;
		min-width: 0;
	}

	.sidebar__user {
		display: flex;
		align-items: center;
		flex: 1 1 auto;
		gap: var(--spacing-sm);
		height: 40px;
		min-width: 0;

		border-radius: var(--radius-sm);
		color: inherit;
		text-decoration: none;
		transition: var(--transition-default);
	}

	.sidebar__user:hover,
	.sidebar__user:focus-visible {
		background-color: var(--tint);
	}

	.sidebar__user:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.sidebar__avatar {
		display: inline-flex;
		flex-shrink: 0;

		width: 40px;
		height: 40px;

		border-radius: 100%;
		overflow: hidden;
	}

	.sidebar__avatar :global(img) {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.sidebar__user-text {
		display: flex;
		flex-direction: column;
		flex: 1 1 auto;
		min-width: 0;
		transition: opacity 0.15s ease-in-out;
	}

	.sidebar__user-name {
		overflow: hidden;
		font: var(--paragrafo);
		font-size: 14px;
		font-weight: 600;
		line-height: 1.2;
		color: var(--text-color-primary);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.sidebar__user-role {
		overflow: hidden;
		font: var(--paragrafo);
		font-size: 12px;
		line-height: 1.25;
		color: var(--text-color-secondary);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.sidebar__logout {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;

		width: 40px;
		height: 40px;
		padding: 0;

		border: none;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--text-color-secondary);

		cursor: pointer;
		transition: var(--transition-default);
	}

	.sidebar__logout:hover,
	.sidebar__logout:focus-visible {
		background-color: var(--tint);
		color: var(--primary-color);
	}

	.sidebar__logout:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.sidebar__logout:disabled {
		cursor: not-allowed;
		opacity: 0.6;
	}

	.sidebar__admin-access {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--spacing-sm);

		width: 100%;
		height: 40px;
		padding-inline: var(--spacing-md);

		border: none;
		border-radius: var(--radius-sm);
		box-shadow: inset 0 0 0 1px var(--primary-color);
		color: var(--primary-color);

		font: var(--button);
		font-size: 14px;
		text-decoration: none;

		transition: var(--transition-default);
	}

	.sidebar__admin-access:hover,
	.sidebar__admin-access:focus-visible {
		background-color: var(--tint);
	}

	.sidebar__admin-access:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.sidebar__close {
		display: none;
		align-items: center;
		justify-content: center;

		width: 40px;
		height: 40px;
		flex-shrink: 0;

		border: none;
		border-radius: 100%;
		background: none;
		color: var(--text-color-secondary);

		cursor: pointer;
		transition: var(--transition-default);
	}

	.sidebar__close:hover,
	.sidebar__close:focus-visible {
		background-color: var(--tint);
		color: var(--primary-color);
	}

	.sidebar__close:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.sidebar__backdrop {
		display: none;
	}

	@media (hover: hover) and (pointer: fine) and (min-width: 1025px) {
		/* Fixa a sidebar para que a expansão por hover/foco aconteça como
		   sobreposição, sem reflow do conteúdo. O trilho compacto é reservado
		   pelo `padding-left` do `.app-shell`. O padding horizontal permanece
		   constante para que os ícones fiquem no mesmo eixo nos dois estados. */
		.sidebar {
			position: fixed;
			inset: 0 auto 0 0;
			z-index: 50;

			width: var(--sidebar-width-compact);
			padding-block: var(--spacing-md);
			padding-inline: var(--spacing-md);
			gap: 12px;
			overflow-x: hidden;

			transition: width 0.2s ease-in-out;
		}

		.sidebar:is(:hover, :has(:focus-visible), .sidebar--pinned) {
			width: var(--sidebar-width-expanded);
		}

		/* Cabeçalho: altura reservada para a troca de logo não deslocar os
		   demais itens. */
		.sidebar__brand {
			justify-content: center;
		}

		.sidebar__logo-collapsed {
			display: inline-flex;
		}

		.sidebar__logo-expanded {
			display: none;
		}

		/* Textos de múltiplas linhas mantêm a largura do estado expandido para
		   não quebrar/desquebrar durante a animação; ficam invisíveis no
		   compacto, mas preservam a altura ocupada. */
		.sidebar__section-label,
		.sidebar__hint,
		.sidebar__search-feedback {
			width: calc(var(--sidebar-width-expanded) - 2 * var(--spacing-md));
			flex-shrink: 0;
		}

		.sidebar__section-label,
		.sidebar__hint,
		.sidebar__search-feedback {
			transition: opacity 0.15s ease-in-out;
		}

		/* Todas as linhas de ação compartilham a mesma caixa compacta: 36px de
		   altura e um slot de ícone de 44px ancorado à esquerda. A largura da
		   linha acompanha a da sidebar, sem alterar a posição do ícone nem o
		   fluxo do rótulo. */
		.sidebar__search,
		.sidebar__cta,
		.sidebar__item,
		.sidebar__utility,
		.sidebar__admin-access,
		.sidebar__user,
		.sidebar__user-row,
		.sidebar__utilities :global(.notification-bell) {
			height: 36px;
		}

		.sidebar__icon-slot,
		.sidebar__utilities :global(.notification-bell__icon) {
			width: 44px;
			height: 36px;
		}

		.sidebar__cta,
		.sidebar__item,
		.sidebar__utility,
		.sidebar__admin-access,
		.sidebar__user,
		.sidebar__utilities :global(.notification-bell) {
			gap: 0;
			width: 100%;
			padding-inline: 0;
			justify-content: flex-start;
		}

		.sidebar__user-row {
			position: relative;
			display: block;
		}

		.sidebar__user-row .sidebar__user {
			width: 100%;
			padding-right: calc(36px + var(--spacing-xs));
		}

		.sidebar__avatar {
			width: 36px;
			height: 36px;
		}

		.sidebar__logout {
			position: absolute;
			top: 0;
			right: 0;

			width: 36px;
			height: 36px;

			opacity: 0;
			pointer-events: none;
			transition: opacity 0.12s ease-in-out;
		}

		.sidebar__search {
			gap: 0;
			padding-inline: 0;
			border-color: transparent;
			background: none;
		}

		:global([data-theme='dark']) .sidebar__search {
			background: none;
		}

		.sidebar__search-button {
			width: 42px;
			height: 34px;
		}

		.sidebar__search-input {
			opacity: 0;
			pointer-events: none;
			transition: opacity 0.15s ease-in-out;
		}

		/* Estado compacto: rótulos e blocos de texto ficam invisíveis, sem
		   sair do layout. */
		.sidebar__cta-label,
		.sidebar__item-label,
		.sidebar__utility-label,
		.sidebar__admin-access-label,
		.sidebar__user-text,
		.sidebar__section-label,
		.sidebar__hint,
		.sidebar__search-feedback,
		.sidebar__utilities :global(.notification-bell__label) {
			opacity: 0;
			pointer-events: none;
		}

		.sidebar:is(:hover, :has(:focus-visible), .sidebar--pinned) .sidebar__brand {
			justify-content: flex-start;
		}

		.sidebar:is(:hover, :has(:focus-visible), .sidebar--pinned) .sidebar__logo-collapsed {
			display: none;
		}

		.sidebar:is(:hover, :has(:focus-visible), .sidebar--pinned) .sidebar__logo-expanded {
			display: inline-flex;
		}

		.sidebar:is(:hover, :has(:focus-visible), .sidebar--pinned) .sidebar__search {
			border-color: var(--white-gray);
			background-color: var(--white);
		}

		:global([data-theme='dark'])
			.sidebar:is(:hover, :has(:focus-visible), .sidebar--pinned)
			.sidebar__search {
			background-color: var(--surface);
		}

		.sidebar:is(:hover, :has(:focus-visible), .sidebar--pinned) .sidebar__logout {
			opacity: 1;
			pointer-events: auto;
			transition: opacity 0.12s ease-in-out 0.1s;
		}

		.sidebar:is(:hover, :has(:focus-visible), .sidebar--pinned) .sidebar__search-input,
		.sidebar:is(:hover, :has(:focus-visible), .sidebar--pinned) .sidebar__cta-label,
		.sidebar:is(:hover, :has(:focus-visible), .sidebar--pinned) .sidebar__item-label,
		.sidebar:is(:hover, :has(:focus-visible), .sidebar--pinned) .sidebar__utility-label,
		.sidebar:is(:hover, :has(:focus-visible), .sidebar--pinned) .sidebar__admin-access-label,
		.sidebar:is(:hover, :has(:focus-visible), .sidebar--pinned) .sidebar__user-text,
		.sidebar:is(:hover, :has(:focus-visible), .sidebar--pinned) .sidebar__section-label,
		.sidebar:is(:hover, :has(:focus-visible), .sidebar--pinned) .sidebar__hint,
		.sidebar:is(:hover, :has(:focus-visible), .sidebar--pinned) .sidebar__search-feedback,
		.sidebar:is(:hover, :has(:focus-visible), .sidebar--pinned)
			.sidebar__utilities
			:global(.notification-bell__label) {
			opacity: 1;
			pointer-events: auto;
		}
	}

	/* Viewports baixos (ex.: notebooks com escala do sistema): aperta a
	   densidade mantendo os mesmos eixos de ícone e a ausência de reflow. */
	@media (hover: hover) and (pointer: fine) and (min-width: 1025px) and (max-height: 720px) {
		.sidebar {
			padding-block: 12px;
			gap: var(--spacing-sm);
		}

		.sidebar__search,
		.sidebar__cta,
		.sidebar__item,
		.sidebar__utility,
		.sidebar__admin-access,
		.sidebar__user,
		.sidebar__user-row,
		.sidebar__utilities :global(.notification-bell) {
			height: 32px;
		}

		.sidebar__icon-slot,
		.sidebar__utilities :global(.notification-bell__icon) {
			height: 32px;
		}

		.sidebar__avatar,
		.sidebar__logout {
			width: 32px;
			height: 32px;
		}

		.sidebar__user-row .sidebar__user {
			padding-right: calc(32px + var(--spacing-xs));
		}

		.sidebar__search-button {
			height: 30px;
		}

		.sidebar__nav,
		.sidebar__utilities {
			gap: 2px;
		}

		.sidebar__footer {
			gap: var(--spacing-xs);
		}
	}

	@media (max-width: 1024px) {
		.sidebar {
			position: fixed;
			inset: 0 auto 0 0;
			z-index: 60;

			visibility: hidden;
			transform: translateX(-100%);
			transition:
				transform 0.3s ease-in-out,
				visibility 0s linear 0.3s;
		}

		.sidebar.open {
			visibility: visible;
			transform: translateX(0);
			transition:
				transform 0.3s ease-in-out,
				visibility 0s linear 0s;
		}

		.sidebar__close {
			display: inline-flex;
		}

		.sidebar__backdrop {
			display: block;
			position: fixed;
			inset: 0;
			z-index: 55;

			border: none;
			background-color: rgba(0, 0, 0, 0.45);
			cursor: pointer;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.sidebar,
		.sidebar * {
			transition: none;
		}
	}
</style>
