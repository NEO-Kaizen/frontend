<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import type { IconSize } from '$lib/types/icons';

	interface Props {
		iconName: 'info' | 'warning';
		iconSize?: IconSize;
		title?: string;
		titleId?: string;
		description: string;
		descriptionId?: string;
	}

	let { iconName, iconSize = 'lg', title, titleId, description, descriptionId }: Props = $props();
</script>

<div class="duplicate-intro">
	<span class="intro-icon" aria-hidden="true">
		<Icon {iconName} {iconSize} />
	</span>
	<div class="intro-copy">
		{#if title}
			<h3 id={titleId}>{title}</h3>
		{/if}
		<p id={descriptionId}>{description}</p>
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
