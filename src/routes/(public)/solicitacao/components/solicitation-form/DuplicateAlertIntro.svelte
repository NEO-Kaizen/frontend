<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';

	interface Props {
		idPrefix: string;
	}

	let { idPrefix }: Props = $props();
</script>

<div class="duplicate-intro">
	<span class="intro-icon" aria-hidden="true">
		<Icon iconName="warning" iconSize="lg" />
	</span>
	<div class="intro-copy">
		<p id={`${idPrefix}-description`}>
			Encontramos solicitações com características muito parecidas com a sua. Revise os itens antes
			de continuar.
		</p>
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

	.intro-copy p {
		margin: 0;
		font: var(--paragrafo);
		font-size: 14px;
		color: var(--black);
	}
</style>
