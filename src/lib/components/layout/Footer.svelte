<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';

	import AssetImage from '$lib/components/AssetImage.svelte';

	// Marca do produto de base (não configurável) — atribuição "powered by".
	const PRODUCT_NAME = 'MAAT Flow';

	// Plataforma da marca base: quando o portal usa este nome, não é um rebrand
	// e a atribuição não é exibida.
	const BASE_PLATFORM_NAME = 'MAAT';

	// Ano exibido no copyright.
	const COPYRIGHT_YEAR = new Date().getFullYear();

	interface Props {
		variant?: 'full' | 'compact';
	}

	let { variant = 'compact' }: Props = $props();

	const portalConfig = $derived(page.data.portalConfig);
	const platformName = $derived(portalConfig.platformName);
	const isRebranded = $derived(platformName !== BASE_PLATFORM_NAME);

	const quickLinks = [
		{ label: 'Abrir solicitação', href: resolve('/(public)/solicitacao') },
		{ label: 'Acompanhar solicitação', href: resolve('/(public)/acompanhar') },
		{ label: 'Acesso administrativo', href: resolve('/(public)/login') }
	];

	const usageTips = [
		'Guarde o número de protocolo para consultar o andamento.',
		'Anexe os documentos necessários no momento da abertura.',
		'É possível indicar até três preferências de horário.'
	];
</script>

<footer class="footer">
	{#if variant === 'full'}
		<div class="footer__inner">
			<div class="footer__columns">
				<section class="footer__brand" aria-labelledby="footer-brand">
					<div class="footer__logo">
						<AssetImage
							lightSrc={portalConfig.assets.logoLightUrl}
							darkSrc={portalConfig.assets.logoDarkUrl}
							alt={platformName}
							tint={portalConfig.assets.logoUsePrimaryColor}
							width={140}
							height={42}
						/>
					</div>
					<p id="footer-brand" class="footer__brand-name">{platformName}</p>
					<p class="footer__tagline">
						Central unificada para abertura e acompanhamento de solicitações.
					</p>
				</section>

				<nav class="footer__section" aria-labelledby="footer-access">
					<h2 id="footer-access" class="footer__title">Acesso rápido</h2>
					<ul class="footer__links" role="list">
						{#each quickLinks as link (link.href)}
							<li><a class="footer__link" href={link.href}>{link.label}</a></li>
						{/each}
					</ul>
				</nav>

				<section class="footer__section" aria-labelledby="footer-usage">
					<h2 id="footer-usage" class="footer__title">Informações importantes</h2>
					<ul class="footer__tips" role="list">
						{#each usageTips as tip (tip)}
							<li>{tip}</li>
						{/each}
					</ul>
				</section>

				<section class="footer__section" aria-labelledby="footer-credits">
					<h2 id="footer-credits" class="footer__title">Desenvolvedores</h2>
					<p class="footer__credits-text">
						Desenvolvido pela <strong>Turma 8 Kaizen</strong> — Alpha EdTech.
					</p>
				</section>
			</div>
		</div>

		<div class="footer__bottom">
			<div class="footer__bottom-inner">
				<p class="footer__copyright">
					© {COPYRIGHT_YEAR}
					{platformName}. Todos os direitos reservados.
				</p>
				{#if isRebranded}
					<p class="footer__powered">Powered by {PRODUCT_NAME}</p>
				{/if}
			</div>
		</div>
	{:else}
		<div class="footer__inner footer__inner--compact">
			<p class="footer__brand-compact">{platformName}</p>

			<div class="footer__center">
				<p class="footer__copyright-compact">
					© {COPYRIGHT_YEAR}
					{platformName}. Todos os direitos reservados.
				</p>
				{#if isRebranded}
					<p class="footer__powered-compact">Powered by {PRODUCT_NAME}</p>
				{/if}
			</div>

			<p class="footer__credits-compact">Desenvolvido pela Turma 8 Kaizen — Alpha EdTech</p>
		</div>
	{/if}
</footer>

<style>
	.footer {
		width: 100%;
		margin-top: auto;
		background-color: var(--white);
		border-top: 1px solid var(--border-color);
		color: var(--text-color-primary);
	}

	/* ---- Variante completa ---- */
	.footer__inner {
		width: 100%;
		max-width: var(--largura-maxima-conteudo);
		margin-inline: auto;
		padding: var(--spacing-xl) var(--spacing-md);
	}

	.footer__columns {
		display: grid;
		grid-template-columns: 1.4fr 1fr 1.2fr 1fr;
		gap: var(--spacing-xl);
		align-items: start;
	}

	.footer__logo {
		display: inline-flex;
		margin-bottom: var(--spacing-md);
	}

	.footer__brand-name {
		margin: 0 0 var(--spacing-sm);
		font: var(--h3);
		color: var(--primary-color);
	}

	.footer__tagline {
		margin: 0;
		max-width: 32ch;
		font: var(--paragrafo);
		font-size: 14px;
		color: var(--text-color-primary);
	}

	.footer__title {
		margin: 0 0 var(--spacing-md);
		font: var(--label);
		font-size: 13px;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--text-color-primary);
	}

	.footer__links,
	.footer__tips {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
	}

	.footer__link,
	.footer__credits-text {
		font: var(--paragrafo);
		font-size: 14px;
		color: var(--text-color-primary);
	}

	.footer__link {
		text-decoration: none;
		transition: var(--transition-default);
	}

	.footer__link:hover {
		color: var(--primary-color);
		text-decoration: underline;
	}

	.footer__link:focus-visible {
		outline: 2px solid var(--primary-color);
		outline-offset: 2px;
		border-radius: var(--radius-sm);
	}

	.footer__tips li {
		position: relative;
		padding-left: var(--spacing-md);
		font: var(--paragrafo);
		font-size: 14px;
		color: var(--text-color-primary);
	}

	.footer__tips li::before {
		content: '';
		position: absolute;
		left: 0;
		top: 9px;
		width: 6px;
		height: 6px;
		border-radius: 100%;
		background-color: var(--primary-color);
	}

	.footer__credits-text {
		margin: 0;
	}

	.footer__credits-text strong {
		color: var(--primary-color);
	}

	.footer__bottom {
		border-top: 1px solid var(--border-color);
	}

	.footer__bottom-inner {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: var(--spacing-sm);
		width: 100%;
		max-width: var(--largura-maxima-conteudo);
		margin-inline: auto;
		padding: var(--spacing-md);
	}

	.footer__copyright,
	.footer__powered {
		margin: 0;
		font-size: 13px;
		color: var(--text-color-primary);
	}

	/* ---- Variante compacta ---- */
	.footer__inner--compact {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		gap: var(--spacing-lg);
		max-width: none;
		padding: var(--spacing-md) var(--spacing-xl);
	}

	.footer__brand-compact {
		justify-self: start;
		margin: 0;
		font-size: 14px;
		font-weight: 700;
		color: var(--primary-color);
		white-space: normal;
		overflow-wrap: anywhere;
		min-width: 0;
	}

	.footer__center {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--spacing-md);
		min-width: 0;
	}

	.footer__copyright-compact,
	.footer__powered-compact,
	.footer__credits-compact {
		margin: 0;
		font-size: 14px;
		white-space: normal;
		overflow-wrap: anywhere;
	}

	.footer__copyright-compact {
		color: var(--text-color-primary);
		text-align: center;
	}

	.footer__powered-compact {
		color: var(--text-color-primary);
		text-align: center;
	}

	.footer__credits-compact {
		justify-self: end;
		color: var(--text-color-primary);
		text-align: right;
	}

	/* ---- Responsivo ---- */
	@media (max-width: 900px) {
		.footer__columns {
			grid-template-columns: 1fr 1fr;
			gap: var(--spacing-lg);
		}
	}

	@media (max-width: 768px) {
		.footer__inner--compact {
			grid-template-columns: 1fr;
			gap: var(--spacing-sm);
			padding: var(--spacing-md);
		}

		.footer__brand-compact,
		.footer__credits-compact {
			justify-self: center;
		}

		.footer__center {
			flex-wrap: wrap;
		}

		.footer__brand-compact,
		.footer__copyright-compact,
		.footer__powered-compact,
		.footer__credits-compact {
			text-align: center;
			white-space: normal;
		}
	}

	@media (max-width: 640px) {
		.footer__columns {
			grid-template-columns: 1fr;
		}

		.footer__tagline {
			max-width: none;
		}

		.footer__bottom-inner {
			justify-content: center;
			text-align: center;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.footer__link {
			transition: none;
		}
	}
</style>
