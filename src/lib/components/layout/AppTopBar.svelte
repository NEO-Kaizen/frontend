<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';

	import AssetImage from '$lib/components/AssetImage.svelte';
	import Button from '$lib/components/Button.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Input from '$lib/components/Input.svelte';
	import NotificationBell from '$lib/components/NotificationBell.svelte';
	import { m } from '$lib/paraglide/messages.js';
	import { locales, setLocale } from '$lib/paraglide/runtime.js';
	import { can, getHomePath, hasAny } from '$lib/services/access.service';
	import { QUEUE_SEARCH_KEYS } from '$lib/types/permission';
	import { searchRequests } from '$lib/services/request.service';
	import { getThemeMode, toggleTheme } from '$lib/states/theme.svelte';
	import { resolveApiAssetUrl } from '$lib/utils/api-assets';
	import { profileDisplayName } from '$lib/utils/profile-labels';
	import { isProtocol } from '$lib/utils/validations';

	interface Props {
		onMenu: () => void;
		showMenu?: boolean;
	}

	let { onMenu, showMenu = true }: Props = $props();

	const SETTINGS_PATH = resolve('/(admin)/configuracoes');
	const QUEUE_PATH = resolve('/(admin)/fila');
	const LOGIN_PATH = resolve('/(public)/login');
	const TRACKING_PATH = resolve('/(public)/acompanhar');
	const PROFILE_PATH = resolve('/(app)/perfil');

	const currentUser = $derived(page.data.user);
	const profileLabel = $derived(currentUser ? profileDisplayName(currentUser.profile) : '');
	const appConfig = $derived(page.data.portalConfig);
	const isAuthenticated = $derived(currentUser != null);
	// Sem fila nem acompanhamento o fallback público devolve 403: esconde a
	// busca em vez de falhar em silêncio. Anônimo continua vendo o fluxo público.
	const canSearchQueue = $derived(hasAny(QUEUE_SEARCH_KEYS, currentUser));
	const canSearch = $derived(
		!isAuthenticated || canSearchQueue || can('request:track', 'own', currentUser)
	);
	const isOwnTrackingHome = $derived(
		isAuthenticated &&
			!canSearchQueue &&
			can('request:track', 'own', currentUser) &&
			getHomePath(currentUser) === TRACKING_PATH &&
			page.url.pathname === TRACKING_PATH
	);
	const userAvatarUrl = $derived(resolveApiAssetUrl(currentUser?.avatarUrl));
	const activeSearch = $derived(page.url.searchParams.get('search') ?? '');
	const isSettingsPage = $derived(page.url.pathname.startsWith(SETTINGS_PATH));
	const currentLocale = $derived(page.data.locale);

	function handleLocaleChange(event: Event) {
		const selected = (event.currentTarget as HTMLSelectElement).value;
		const nextLocale = locales.find((locale) => locale === selected);
		if (!nextLocale || nextLocale === currentLocale) return;
		void setLocale(nextLocale);
	}

	// `isMounted` evita divergência de hidratação: no SSR o modo é sempre o
	// claro; no cliente o valor real vem do localStorage/sistema.
	let isMounted = $state(false);
	onMount(() => {
		isMounted = true;
	});
	const isDarkTheme = $derived(isMounted && getThemeMode() === 'dark');

	type SearchFeedback = {
		message: string;
		canRetry: boolean;
		contextual?: boolean;
	};

	let isSearching = $state(false);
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

	function readSearchTerm(form: HTMLFormElement | null): string {
		if (!form) return '';

		const formData = new FormData(form);
		return String(formData.get('pesquisar-chamados') ?? '').trim();
	}

	async function executeSearch(value: string) {
		if (isSearching) return;

		isSearching = true;
		searchError = null;

		try {
			if (canSearchQueue) {
				const searchParams = new URLSearchParams({ search: value });

				// Plugin não aceita query string após resolve() (eslint-plugin-svelte#1327);
				// a navegação é validada em runtime pelo SvelteKit.
				// eslint-disable-next-line svelte/no-navigation-without-resolve
				await goto(`${QUEUE_PATH}?${searchParams.toString()}`);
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
				return;
			}

			const searchParams = new URLSearchParams({ email: value });

			// Plugin não aceita query string após resolve() (eslint-plugin-svelte#1327);
			// a navegação é validada em runtime pelo SvelteKit.
			// eslint-disable-next-line svelte/no-navigation-without-resolve
			await goto(`${TRACKING_PATH}?${searchParams.toString()}`);
		} catch {
			searchError = {
				message: 'Não foi possível concluir a busca. Tente novamente.',
				canRetry: true
			};
		} finally {
			isSearching = false;
		}
	}

	async function handleSearchSubmit(event: SubmitEvent) {
		event.preventDefault();

		const value = readSearchTerm(event.currentTarget as HTMLFormElement);

		if (!value) return;

		await executeSearch(value);
	}

	async function retrySearch() {
		const value = readSearchTerm(searchForm);

		if (!value) {
			searchError = null;
			return;
		}

		await executeSearch(value);
	}
</script>

<header class="topbar">
	{#if showMenu}
		<button
			class="topbar__menu"
			type="button"
			aria-label={m['layout.topbar.openMenu']()}
			aria-controls="app-sidebar"
			onclick={onMenu}
		>
			<Icon iconName="menu" iconSize="md" />
		</button>
	{/if}

	{#if canSearch}
		<div class="topbar__search-area">
			<form
				role="search"
				class="topbar__search"
				aria-busy={isSearching}
				bind:this={searchForm}
				onsubmit={handleSearchSubmit}
			>
				<Input
					type="search"
					placeholder={m['layout.topbar.searchPlaceholder']()}
					aria-label={m['layout.topbar.searchLabel']()}
					name="pesquisar-chamados"
					value={activeSearch}
					actionIcon="search"
					actionLabel={m['layout.topbar.searchAction']()}
					onAction={() => searchForm?.requestSubmit()}
				/>
			</form>

			{#if isSearching}
				<div class="topbar__search-feedback" role="status" aria-live="polite">
					{m['layout.topbar.searching']()}
				</div>
			{:else if searchError}
				<div class="topbar__search-feedback topbar__search-feedback--error" role="alert">
					<span>{searchError.message}</span>
					{#if searchError.canRetry}
						<Button variant="outline" onclick={() => void retrySearch()}>
							{m['layout.topbar.searchRetry']()}
						</Button>
					{/if}
				</div>
			{/if}
		</div>
	{/if}

	<div class="topbar__actions">
		{#if isAuthenticated}
			<NotificationBell userId={currentUser?.id ?? null} />
		{/if}

		<button
			class="topbar__icon"
			type="button"
			aria-label={m['layout.topbar.help']()}
			title={m['layout.topbar.helpSoon']()}
			disabled
		>
			<Icon iconName="help" iconSize="md" />
		</button>

		{#if !isSettingsPage}
			<button
				class="topbar__icon"
				type="button"
				aria-label={isDarkTheme ? m['layout.topbar.themeLight']() : m['layout.topbar.themeDark']()}
				title={isDarkTheme ? m['layout.topbar.themeLight']() : m['layout.topbar.themeDark']()}
				onclick={toggleTheme}
			>
				<Icon iconName={isDarkTheme ? 'lightMode' : 'darkMode'} iconSize="md" />
			</button>
		{/if}

		<label class="topbar__language" title={m['layout.topbar.language']()}>
			<Icon iconName="language" iconSize="md" />
			<select
				class="topbar__language-select"
				aria-label={m['layout.topbar.language']()}
				value={currentLocale}
				onchange={handleLocaleChange}
			>
				{#each locales as locale (locale)}
					<option value={locale}>
						{locale === 'pt-BR' ? m['layout.topbar.languagePt']() : m['layout.topbar.languageEn']()}
					</option>
				{/each}
			</select>
		</label>

		<span class="topbar__divider" aria-hidden="true"></span>

		{#if isAuthenticated}
			<a
				class="topbar__profile"
				href={PROFILE_PATH}
				aria-label={m['layout.topbar.openProfile']({
					name: currentUser?.name ?? m['layout.topbar.defaultUser']()
				})}
				title={m['layout.topbar.profile']()}
			>
				<span class="topbar__profile-text">
					<span class="topbar__profile-name">{currentUser?.name}</span>
					<span class="topbar__profile-label">{profileLabel}</span>
				</span>
				<span class="topbar__avatar">
					{#if userAvatarUrl}
						<img
							src={userAvatarUrl}
							alt={m['layout.topbar.avatarAlt']({
								name: currentUser?.name ?? m['layout.topbar.defaultUser']()
							})}
						/>
					{:else}
						<AssetImage
							lightSrc={appConfig.assets.avatarLightUrl}
							darkSrc={appConfig.assets.avatarDarkUrl}
							alt={m['layout.topbar.defaultAvatarAlt']()}
							width="100%"
							height="100%"
						/>
					{/if}
				</span>
			</a>
		{:else}
			<Button
				variant="outline"
				onclick={() => {
					goto(LOGIN_PATH);
				}}
			>
				<Icon iconName="login" iconSize="md" />
				{m['layout.topbar.access']()}
			</Button>
		{/if}
	</div>
</header>

<style>
	.topbar {
		position: sticky;
		top: 0;
		z-index: 40;

		display: flex;
		align-items: center;
		gap: var(--spacing-md);

		min-height: 72px;
		padding: var(--spacing-sm) var(--spacing-lg);

		background-color: var(--white);
		border-bottom: var(--border-default);
	}

	.topbar__menu {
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

	.topbar__menu:hover,
	.topbar__menu:focus-visible {
		background-color: var(--tint);
		color: var(--primary-color);
	}

	.topbar__menu:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.topbar__search-area {
		position: relative;
		flex: 1;
		max-width: 520px;
	}

	.topbar__search {
		width: 100%;
	}

	.topbar__search-feedback {
		position: absolute;
		top: calc(100% + var(--spacing-xs));
		left: 0;
		z-index: 50;

		display: flex;
		align-items: center;
		gap: var(--spacing-sm);

		width: 100%;
		padding: var(--spacing-sm);

		font: var(--label);
		color: var(--text-color-secondary);
		background-color: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-md);
		box-shadow: var(--regular-shadow);
	}

	.topbar__search-feedback--error {
		color: var(--status-red);
	}

	.topbar__search-feedback span {
		flex: 1;
	}

	.topbar__actions {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);
		margin-left: auto;
	}

	.topbar__icon {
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

	.topbar__icon:hover:not(:disabled),
	.topbar__icon:focus-visible {
		background-color: var(--tint);
		color: var(--primary-color);
	}

	.topbar__icon:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.topbar__icon:disabled {
		cursor: default;
		opacity: 0.55;
	}

	.topbar__language {
		display: inline-flex;
		align-items: center;
		gap: var(--spacing-xs);

		padding: var(--spacing-xs) var(--spacing-sm);

		border-radius: var(--radius-md);
		color: var(--text-color-secondary);
		transition: var(--transition-default);
	}

	.topbar__language:hover,
	.topbar__language:focus-within {
		background-color: var(--tint);
		color: var(--primary-color);
	}

	.topbar__language-select {
		border: none;
		background: none;
		color: inherit;
		font: var(--button);
		font-weight: 500;
		cursor: pointer;
	}

	.topbar__language-select:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.topbar__divider {
		width: 1px;
		height: 32px;
		background-color: var(--white-gray);
	}

	.topbar__profile {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);

		padding: var(--spacing-xs) var(--spacing-sm);

		border-radius: var(--radius-md);
		color: inherit;
		text-decoration: none;
		transition: var(--transition-default);
	}

	.topbar__profile:hover,
	.topbar__profile:focus-visible {
		background-color: var(--tint);
	}

	.topbar__profile:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.topbar__profile-text {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
	}

	.topbar__profile-name {
		font: var(--paragrafo);
		font-weight: 600;
		color: var(--text-color-primary);
	}

	.topbar__profile-label {
		font: var(--paragrafo);
		font-size: 13px;
		color: var(--text-color-secondary);
	}

	.topbar__avatar {
		display: inline-flex;
		width: 42px;
		height: 42px;
		flex-shrink: 0;

		border-radius: 100%;
		overflow: hidden;
	}

	.topbar__avatar :global(img),
	.topbar__avatar :global(.asset-tint) {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	@media (max-width: 1024px) {
		.topbar__menu {
			display: inline-flex;
		}
	}

	@media (max-width: 720px) {
		.topbar__profile-text {
			display: none;
		}

		.topbar__search-area {
			max-width: none;
		}
	}

	@media (max-width: 560px) {
		.topbar {
			gap: var(--spacing-sm);
			padding-inline: var(--spacing-md);
		}

		.topbar__divider {
			display: none;
		}
	}
</style>
