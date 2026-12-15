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
	const QUEUE_PATH = resolve('/(admin)/fila');
	const DASHBOARD_PATH = resolve('/(admin)/dashboard');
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
	const isSettingsPage = $derived(page.url.pathname.startsWith(SETTINGS_PATH));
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
	const SIDEBAR_HOVER_EXPAND_KEY = 'maat.sidebar.hover-expand';
	// Padr?o: trilho compacto com expans?o por hover/foco (comportamento atual do homolog).
	let hoverExpandEnabled = $state(true);
	onMount(() => {
		isMounted = true;
		try {
			const stored = localStorage.getItem(SIDEBAR_HOVER_EXPAND_KEY);
			if (stored === 'false') hoverExpandEnabled = false;
			if (stored === 'true') hoverExpandEnabled = true;
		} catch {
			// Storage indispon?vel: mant?m padr?o.
		}
	});
	const isDarkTheme = $derived(isMounted && getThemeMode() === 'dark');

	function toggleSidebarHoverExpand() {
		hoverExpandEnabled = !hoverExpandEnabled;
		try {
			localStorage.setItem(SIDEBAR_HOVER_EXPAND_KEY, String(hoverExpandEnabled));
		} catch {
			// Sem persist?ncia: mant?m apenas o estado em mem?ria.
		}
	}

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
			items.push({ name: 'Dashboard', icon: 'queueChart', href: DASHBOARD_PATH });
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

	const currentYear = new Date().getFullYear();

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
	class:sidebar--no-hover-expand={!hoverExpandEnabled}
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

			<div class="sidebar__header-actions">
				<button
					class="sidebar__collapse-toggle"
					type="button"
					aria-label={hoverExpandEnabled ? 'Recolher menu lateral' : 'Expandir menu lateral'}
					aria-pressed={!hoverExpandEnabled}
					aria-controls="app-sidebar"
					title={hoverExpandEnabled ? 'Recolher menu lateral' : 'Expandir menu lateral'}
					onclick={toggleSidebarHoverExpand}
				>
					<Icon iconName={hoverExpandEnabled ? 'panelClose' : 'panelOpen'} iconSize="md" />
				</button>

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
			<Icon iconName="addCircle" iconSize="md" />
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
					<Icon iconName={item.icon} iconSize="md" />
					<span class="sidebar__item-label">{item.name}</span>
				</a>
			{/each}
		</nav>
		{#if !currentUser}
			<p class="sidebar__hint">Busque solicitações ou inicie uma nova solicitação.</p>
		{/if}
	{:else}
		<div class="sidebar__nav">
			<p class="sidebar__section-label">Solicitações</p>
			<p class="sidebar__hint">
				{#if canCreateRequest}
					Inicie uma nova solicitação.
				{:else if canSearch}
					Busque solicitações.
				{:else}
					Seu perfil não possui permissões de acesso. Fale com um administrador.
				{/if}
			</p>
		</div>
	{/if}

	<div class="sidebar__footer">
		<div class="sidebar__divider"></div>

		<div class="sidebar__utilities">
			{#if currentUser}
				<div class="sidebar__notification">
					<NotificationBell
						userId={currentUser.id}
						isCenterOpen={isNotificationCenterOpen}
						onToggle={onToggleNotificationCenter}
					/>
					<span class="sidebar__utility-label" aria-hidden="true">Notificações</span>
				</div>
			{/if}

			{#if !isSettingsPage}
				<button
					class="sidebar__utility"
					type="button"
					aria-label={isDarkTheme ? 'Ativar tema claro' : 'Ativar tema escuro'}
					title={isDarkTheme ? 'Ativar tema claro' : 'Ativar tema escuro'}
					onclick={toggleTheme}
				>
					<Icon iconName={isDarkTheme ? 'lightMode' : 'darkMode'} iconSize="md" />
					<span class="sidebar__utility-label">
						{isDarkTheme ? 'Tema claro' : 'Tema escuro'}
					</span>
				</button>
			{/if}
		</div>

		{#if currentUser}
			<a class="sidebar__user" href={PROFILE_PATH} onclick={onClose} title="Meus dados">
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
				<span class="sidebar__user-text">
					<span class="sidebar__user-name">{currentUser.name}</span>
					<span class="sidebar__user-role">{profileLabel}</span>
				</span>
			</a>

			<button
				class="sidebar__logout"
				type="button"
				aria-label="Sair"
				disabled={isLoggingOut}
				aria-busy={isLoggingOut}
				onclick={handleLogout}
			>
				<Icon iconName="logout" iconSize="md" />
				<span class="sidebar__logout-label">Sair</span>
			</button>

			<p class="sidebar__copyright">
				© {currentYear}
				{appConfig.platformName} Flow. Todos os direitos reservados.
			</p>
		{:else}
			<a class="sidebar__admin-access" href={LOGIN_PATH} onclick={onClose}>
				<Icon iconName="adminPanel" iconSize="md" />
				<span class="sidebar__admin-access-label">Acesso Administrativo</span>
			</a>

			<p class="sidebar__copyright">{appConfig.platformName} Flow</p>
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

		overflow-y: auto;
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
	}

	.sidebar__brand {
		display: flex;
		align-items: center;
		flex: 1;
		min-width: 0;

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
		padding: var(--spacing-sm) var(--spacing-md);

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

	.sidebar__utility {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);

		padding: var(--spacing-xs) var(--spacing-md);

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
	.sidebar__utility:focus-visible {
		background-color: var(--tint);
		color: var(--primary-color);
	}

	.sidebar__utility:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.sidebar__utility:disabled {
		cursor: default;
		opacity: 0.55;
	}

	.sidebar__notification {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);

		padding: var(--spacing-xs) var(--spacing-md);

		color: var(--text-color-secondary);
		font: var(--paragrafo);
		font-size: 14px;
	}

	.sidebar__user {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);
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
		min-width: 0;
	}

	.sidebar__user-name {
		overflow: hidden;
		font: var(--paragrafo);
		font-size: 14px;
		font-weight: 600;
		color: var(--text-color-primary);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.sidebar__user-role {
		font: var(--paragrafo);
		font-size: 12px;
		color: var(--text-color-secondary);
	}

	.sidebar__logout {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);

		padding: var(--spacing-xs) 0;

		border: none;
		background: none;
		color: var(--text-color-primary);

		font: var(--paragrafo);
		font-size: 14px;

		cursor: pointer;
		transition: var(--transition-default);
	}

	.sidebar__logout:hover,
	.sidebar__logout:focus-visible {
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

		height: 40px;
		padding-inline: var(--spacing-md);

		border: 1px solid var(--primary-color);
		border-radius: var(--radius-sm);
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

	.sidebar__copyright {
		font: var(--paragrafo);
		font-size: 11px;
		line-height: 1.5;
		color: var(--text-color-secondary);
	}

	.sidebar__header-actions {
		display: flex;
		align-items: center;
		gap: var(--spacing-xs);
		margin-left: auto;
		flex-shrink: 0;
	}

	.sidebar__collapse-toggle {
		display: inline-flex;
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

	.sidebar__collapse-toggle:hover,
	.sidebar__collapse-toggle:focus-visible {
		background-color: var(--tint);
		color: var(--primary-color);
	}

	.sidebar__collapse-toggle:focus-visible {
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
		   pelo `padding-left` do `.app-shell`. */
		.sidebar {
			position: fixed;
			inset: 0 auto 0 0;
			z-index: 50;

			width: var(--sidebar-width-compact);
			padding-inline: var(--spacing-md);
			overflow-x: hidden;

			transition:
				width 0.2s ease-in-out,
				padding 0.2s ease-in-out;
		}

		.sidebar:not(.sidebar--no-hover-expand):hover,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) {
			width: var(--sidebar-width-expanded);
			padding-inline: var(--spacing-lg);
		}

		/* Estado compacto: apenas ícones, alinhados ao centro. Os rótulos
		   permanecem no DOM (visualmente ocultos) para preservar o nome
		   acessível dos links. */
		.sidebar__header {
			align-items: center;
		}

		.sidebar__brand {
			justify-content: center;
		}

		.sidebar__logo-expanded,
		.sidebar__section-label,
		.sidebar__hint,
		.sidebar__utility-label,
		.sidebar__copyright,
		.sidebar__search-input {
			display: none;
		}

		/* Rótulos dos controles continuam no DOM (apenas visualmente ocultos)
		   para preservar o nome acessível no estado compacto. */
		.sidebar__cta-label,
		.sidebar__item-label,
		.sidebar__admin-access-label,
		.sidebar__logout-label,
		.sidebar__user-text {
			position: absolute;
			width: 1px;
			height: 1px;
			margin: -1px;
			padding: 0;
			overflow: hidden;
			white-space: nowrap;
			border: 0;
			clip: rect(0 0 0 0);
		}

		.sidebar__logo-collapsed {
			display: inline-flex;
		}

		.sidebar__search {
			justify-content: center;
			padding-inline: 0;
			border-color: transparent;
			background: none;
		}

		:global([data-theme='dark']) .sidebar:not(:hover):not(:has(:focus-visible)) .sidebar__search {
			background: none;
		}

		.sidebar__cta {
			width: 44px;
			margin-inline: auto;
			padding-inline: 0;
		}

		.sidebar__item {
			justify-content: center;
			padding-inline: 0;
		}

		.sidebar__utility {
			justify-content: center;
			padding-inline: 0;
		}

		.sidebar__notification {
			justify-content: center;
			padding-inline: 0;
		}

		.sidebar__user {
			justify-content: center;
		}

		.sidebar__logout {
			justify-content: center;
		}

		.sidebar__admin-access {
			width: 44px;
			margin-inline: auto;
			padding-inline: 0;
		}

		/* Expansão: restaura o layout completo por cima do conteúdo. */
		.sidebar:not(.sidebar--no-hover-expand):hover .sidebar__header,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) .sidebar__header {
			align-items: stretch;
		}

		.sidebar:not(.sidebar--no-hover-expand):hover .sidebar__brand,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) .sidebar__brand {
			justify-content: flex-start;
		}

		.sidebar:not(.sidebar--no-hover-expand):hover .sidebar__logo-collapsed,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) .sidebar__logo-collapsed {
			display: none;
		}

		.sidebar:not(.sidebar--no-hover-expand):hover .sidebar__logo-expanded,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) .sidebar__logo-expanded {
			display: inline-flex;
		}

		.sidebar:not(.sidebar--no-hover-expand):hover .sidebar__section-label,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) .sidebar__section-label,
		.sidebar:not(.sidebar--no-hover-expand):hover .sidebar__hint,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) .sidebar__hint,
		.sidebar:not(.sidebar--no-hover-expand):hover .sidebar__copyright,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) .sidebar__copyright {
			display: block;
		}

		.sidebar:not(.sidebar--no-hover-expand):hover .sidebar__cta-label,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) .sidebar__cta-label,
		.sidebar:not(.sidebar--no-hover-expand):hover .sidebar__item-label,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) .sidebar__item-label,
		.sidebar:not(.sidebar--no-hover-expand):hover .sidebar__utility-label,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) .sidebar__utility-label,
		.sidebar:not(.sidebar--no-hover-expand):hover .sidebar__admin-access-label,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) .sidebar__admin-access-label,
		.sidebar:not(.sidebar--no-hover-expand):hover .sidebar__logout-label,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) .sidebar__logout-label {
			position: static;
			display: inline;
			width: auto;
			height: auto;
			margin: 0;
			overflow: visible;
			white-space: normal;
			clip: auto;
		}

		.sidebar:not(.sidebar--no-hover-expand):hover .sidebar__search-input,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) .sidebar__search-input {
			display: block;
		}

		.sidebar:not(.sidebar--no-hover-expand):hover .sidebar__search,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) .sidebar__search {
			justify-content: flex-start;
			padding-inline: var(--spacing-sm);
			border-color: var(--white-gray);
			background-color: var(--white);
		}

		:global([data-theme='dark']) .sidebar:not(.sidebar--no-hover-expand):hover .sidebar__search,
		:global([data-theme='dark'])
			.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible)
			.sidebar__search {
			background-color: var(--surface);
		}

		.sidebar:not(.sidebar--no-hover-expand):hover .sidebar__cta,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) .sidebar__cta {
			width: auto;
			margin-inline: 0;
			padding-inline: var(--spacing-md);
		}

		.sidebar:not(.sidebar--no-hover-expand):hover .sidebar__item,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) .sidebar__item {
			justify-content: flex-start;
			padding-inline: var(--spacing-md);
		}

		.sidebar:not(.sidebar--no-hover-expand):hover .sidebar__utility,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) .sidebar__utility {
			justify-content: flex-start;
			padding-inline: var(--spacing-md);
		}

		.sidebar:not(.sidebar--no-hover-expand):hover .sidebar__notification,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) .sidebar__notification {
			justify-content: flex-start;
			padding-inline: var(--spacing-md);
		}

		.sidebar:not(.sidebar--no-hover-expand):hover .sidebar__user,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) .sidebar__user {
			justify-content: flex-start;
		}

		.sidebar:not(.sidebar--no-hover-expand):hover .sidebar__logout,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) .sidebar__logout {
			display: flex;
			justify-content: flex-start;
		}

		.sidebar:not(.sidebar--no-hover-expand):hover .sidebar__user-text,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) .sidebar__user-text {
			position: static;
			display: flex;
			width: auto;
			height: auto;
			margin: 0;
			overflow: visible;
			white-space: normal;
			clip: auto;
		}

		.sidebar:not(.sidebar--no-hover-expand):hover .sidebar__admin-access,
		.sidebar:not(.sidebar--no-hover-expand):has(:focus-visible) .sidebar__admin-access {
			width: auto;
			margin-inline: 0;
			padding-inline: var(--spacing-md);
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

		.sidebar__collapse-toggle {
			display: none;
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
