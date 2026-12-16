<script lang="ts">
	import { page } from '$app/state';
	import Icon from '$lib/components/Icon.svelte';
	import { FAQ_CATEGORIES, normalizeFaqText } from '$lib/constants/faq';

	let search = $state('');

	const normalizedSearch = $derived(normalizeFaqText(search));

	const filteredCategories = $derived.by(() => {
		if (!normalizedSearch) return FAQ_CATEGORIES;

		return FAQ_CATEGORIES.map((category) => {
			const categoryMatches = normalizeFaqText(
				`${category.title} ${category.description}`
			).includes(normalizedSearch);

			const items = category.items.filter((item) => {
				const haystack = normalizeFaqText(
					`${item.question} ${item.answer} ${(item.tags ?? []).join(' ')}`
				);
				return categoryMatches || haystack.includes(normalizedSearch);
			});

			return { ...category, items };
		}).filter((category) => category.items.length > 0);
	});

	const totalResults = $derived(
		filteredCategories.reduce((sum, category) => sum + category.items.length, 0)
	);

	const hasSearch = $derived(normalizedSearch.length > 0);
</script>

<svelte:head>
	<title>Perguntas frequentes - {page.data.portalConfig.platformName}</title>
</svelte:head>

<main class="content-container faq-page">
	<header class="faq-page__header">
		<p class="faq-page__eyebrow">Ajuda</p>
		<h1>Perguntas frequentes</h1>
		<p class="faq-page__lead">
			Encontre respostas sobre solicitações, acompanhamento e acesso ao portal.
		</p>
	</header>

	<section class="faq-search" aria-labelledby="faq-search-label">
		<div class="faq-search__field">
			<label id="faq-search-label" class="faq-search__label" for="faq-search-input">
				Buscar nas perguntas frequentes
			</label>
			<div class="faq-search__control">
				<span class="faq-search__icon" aria-hidden="true">
					<Icon iconName="search" iconSize="md" />
				</span>
				<input
					id="faq-search-input"
					class="faq-search__input"
					type="search"
					bind:value={search}
					placeholder="Ex.: protocolo, acompanhar, login"
					autocomplete="off"
					spellcheck="false"
				/>
				{#if search}
					<button
						class="faq-search__clear"
						type="button"
						onclick={() => (search = '')}
						aria-label="Limpar busca"
					>
						<Icon iconName="close" iconSize="sm" />
					</button>
				{/if}
			</div>
			<p class="faq-search__hint">Digite uma palavra-chave para filtrar as perguntas.</p>
		</div>

		<div class="faq-search__meta" aria-live="polite">
			{#if hasSearch}
				<p>
					{totalResults}
					{totalResults === 1 ? 'resultado encontrado' : 'resultados encontrados'}.
				</p>
			{:else}
				<p>
					{FAQ_CATEGORIES.reduce((sum, c) => sum + c.items.length, 0)} perguntas em {FAQ_CATEGORIES.length}
					categorias.
				</p>
			{/if}
		</div>
	</section>

	<div class="faq-layout">
		<nav class="faq-nav" aria-label="Categorias das perguntas frequentes">
			<p class="faq-nav__title">Categorias</p>
			<ul class="faq-nav__list">
				{#each filteredCategories as category (category.id)}
					<li>
						<a class="faq-nav__link" href={`#${category.id}`}>
							<span>{category.title}</span>
							<span class="faq-nav__count">{category.items.length}</span>
						</a>
					</li>
				{/each}
			</ul>
		</nav>

		<div class="faq-content">
			{#if filteredCategories.length === 0}
				<div class="faq-empty" role="status" aria-live="polite">
					<p class="faq-empty__title">Nenhuma pergunta encontrada</p>
					<p class="faq-empty__text">
						Não encontramos resultados para "<strong>{search}</strong>". Tente outro termo, como
						"protocolo", "acompanhamento" ou "login".
					</p>
					<button class="faq-empty__action" type="button" onclick={() => (search = '')}>
						Limpar busca
					</button>
				</div>
			{:else}
				{#each filteredCategories as category (category.id)}
					<section class="faq-category" id={category.id} aria-labelledby={`${category.id}-title`}>
						<div class="faq-category__header">
							<h2 id={`${category.id}-title`} class="faq-category__title">{category.title}</h2>
							<p class="faq-category__description">{category.description}</p>
						</div>

						<div class="faq-category__items">
							{#each category.items as item (item.id)}
								<details class="faq-item" id={item.id}>
									<summary class="faq-item__question">
										<span class="faq-item__question-text">{item.question}</span>
										<span class="faq-item__chevron" aria-hidden="true">
											<Icon iconName="chevronDown" iconSize="sm" />
										</span>
									</summary>
									<div class="faq-item__answer">
										<p>{item.answer}</p>
									</div>
								</details>
							{/each}
						</div>
					</section>
				{/each}
			{/if}
		</div>
	</div>
</main>

<style>
	.faq-page {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xl);
		max-width: 1120px;
	}

	.faq-page__header {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
	}

	.faq-page__eyebrow {
		margin: 0;
		font: var(--label);
		color: var(--primary-color);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.faq-page__header h1 {
		margin: 0;
		color: var(--text-color-primary);
	}

	.faq-page__lead {
		margin: 0;
		color: var(--text-color-secondary);
		max-width: 720px;
	}

	.faq-search {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		padding: var(--spacing-lg);
		background: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-md);
	}

	:global([data-theme='dark']) .faq-search {
		background: var(--surface);
	}

	.faq-search__field {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
	}

	.faq-search__label {
		font: var(--label);
		color: var(--text-color-primary);
	}

	.faq-search__control {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);
		min-height: 48px;
		padding: 0 var(--spacing-md);
		border: var(--border-default);
		border-radius: var(--radius-sm);
		background: var(--white);
		transition: var(--transition-default);
	}

	:global([data-theme='dark']) .faq-search__control {
		background: var(--background-color);
	}

	.faq-search__control:focus-within {
		border-color: var(--secondary-color);
		outline: 2px solid color-mix(in srgb, var(--secondary-color) 20%, transparent);
		outline-offset: 1px;
	}

	.faq-search__icon {
		display: inline-flex;
		color: var(--text-color-secondary);
		flex-shrink: 0;
	}

	.faq-search__input {
		flex: 1;
		min-width: 0;
		border: none;
		background: transparent;
		color: var(--text-color-primary);
		font: var(--paragrafo);
		outline: none;
	}

	.faq-search__input::placeholder {
		color: var(--text-color-secondary);
	}

	.faq-search__clear {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 28px;
		padding: 0;
		border: none;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--text-color-secondary);
		cursor: pointer;
	}

	.faq-search__clear:hover,
	.faq-search__clear:focus-visible {
		color: var(--primary-color);
		background: color-mix(in srgb, var(--primary-color) 8%, transparent);
	}

	.faq-search__clear:focus-visible,
	.faq-nav__link:focus-visible,
	.faq-item__question:focus-visible,
	.faq-empty__action:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.faq-search__hint,
	.faq-search__meta p {
		margin: 0;
		font-size: 14px;
		color: var(--text-color-secondary);
	}

	.faq-layout {
		display: grid;
		grid-template-columns: minmax(220px, 280px) minmax(0, 1fr);
		gap: var(--spacing-xl);
		align-items: start;
	}

	.faq-nav {
		position: sticky;
		top: var(--spacing-lg);
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		padding: var(--spacing-lg);
		background: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-md);
	}

	:global([data-theme='dark']) .faq-nav {
		background: var(--surface);
	}

	.faq-nav__title {
		margin: 0;
		font: var(--label);
		color: var(--text-color-primary);
	}

	.faq-nav__list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
	}

	.faq-nav__link {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--spacing-sm);
		padding: var(--spacing-sm) var(--spacing-sm);
		border-radius: var(--radius-sm);
		color: var(--text-color-primary);
		text-decoration: none;
		font-size: 14px;
	}

	.faq-nav__link:hover {
		background: color-mix(in srgb, var(--primary-color) 6%, transparent);
		color: var(--primary-color);
	}

	.faq-nav__count {
		min-width: 24px;
		padding: 2px 8px;
		border-radius: 999px;
		background: var(--white-gray);
		color: var(--text-color-secondary);
		font-size: 12px;
		text-align: center;
	}

	.faq-content {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-lg);
		min-width: 0;
	}

	.faq-category {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
		padding: var(--spacing-lg);
		background: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-md);
		scroll-margin-top: var(--spacing-lg);
	}

	:global([data-theme='dark']) .faq-category {
		background: var(--surface);
	}

	.faq-category__header {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.faq-category__title {
		margin: 0;
		font-size: 1.25rem;
		color: var(--text-color-primary);
	}

	.faq-category__description {
		margin: 0;
		color: var(--text-color-secondary);
	}

	.faq-category__items {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
	}

	.faq-item {
		border: var(--border-default);
		border-radius: var(--radius-sm);
		background: color-mix(in srgb, var(--white-gray) 35%, transparent);
	}

	:global([data-theme='dark']) .faq-item {
		background: color-mix(in srgb, var(--white) 3%, transparent);
	}

	.faq-item__question {
		list-style: none;
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--spacing-md);
		padding: var(--spacing-md);
		cursor: pointer;
		color: var(--text-color-primary);
		font-weight: 600;
	}

	.faq-item__question::-webkit-details-marker {
		display: none;
	}

	.faq-item__question-text {
		flex: 1;
		min-width: 0;
	}

	.faq-item__chevron {
		display: inline-flex;
		color: var(--text-color-secondary);
		transition: transform 0.2s ease;
		margin-top: 2px;
	}

	.faq-item[open] .faq-item__chevron {
		transform: rotate(180deg);
	}

	.faq-item__answer {
		padding: 0 var(--spacing-md) var(--spacing-md);
		color: var(--text-color-secondary);
	}

	.faq-item__answer p {
		margin: 0;
		line-height: 1.7;
	}

	.faq-empty {
		padding: var(--spacing-xl);
		border: var(--border-default);
		border-radius: var(--radius-md);
		background: var(--white);
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
	}

	:global([data-theme='dark']) .faq-empty {
		background: var(--surface);
	}

	.faq-empty__title {
		margin: 0;
		font: var(--label);
		font-size: 1rem;
		color: var(--text-color-primary);
	}

	.faq-empty__text {
		margin: 0;
		color: var(--text-color-secondary);
	}

	.faq-empty__action {
		align-self: flex-start;
		margin-top: var(--spacing-xs);
		padding: var(--spacing-sm) var(--spacing-md);
		border: var(--border-default);
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--primary-color);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	@media (max-width: 900px) {
		.faq-layout {
			grid-template-columns: 1fr;
		}

		.faq-nav {
			position: static;
		}

		.faq-nav__list {
			flex-direction: row;
			flex-wrap: wrap;
		}

		.faq-nav__link {
			border: var(--border-default);
			background: color-mix(in srgb, var(--white-gray) 30%, transparent);
		}
	}
</style>
