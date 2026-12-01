<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';

	interface Props {
		variant: 'inline' | 'modal';
		idPrefix: string;
	}

	let { variant, idPrefix }: Props = $props();

	const intro = $derived(
		variant === 'inline'
			? {
					iconName: 'info' as const,
					iconSize: 'md' as const,
					title: 'Características em comum',
					description:
						'Encontramos solicitações parecidas com a sua. Isso não bloqueia o avanço do cadastro.'
				}
			: {
					iconName: 'warning' as const,
					iconSize: 'lg' as const,
					title: null,
					description:
						'Encontramos solicitações com características muito parecidas com a sua. Revise os itens antes de continuar.'
				}
	);
</script>

<div class="duplicate-intro">
	<span class="intro-icon" aria-hidden="true">
		<Icon iconName={intro.iconName} iconSize={intro.iconSize} />
	</span>
	<div class="intro-copy">
		{#if intro.title}
			<h3 id={`${idPrefix}-title`}>{intro.title}</h3>
		{/if}
		<p id={`${idPrefix}-description`}>{intro.description}</p>
	</div>
</div>

<style>
	.duplicate-intro {
		display: flex;
		align-items: flex-start;
		gap: var(--spacing-sm);
	}

	.intro-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		color: var(--status-yellow);
	}

	.intro-copy {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
	}

	.intro-copy h3 {
		margin: 0;
		font: var(--h3);
		color: var(--heading-color);
	}

	.intro-copy p {
		margin: 0;
		font: var(--paragrafo);
		font-size: 14px;
		color: var(--black);
	}
</style>
