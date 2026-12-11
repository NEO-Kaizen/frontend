<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		title: string;
		description: string;
		// Nível do título: 3 quando o painel está dentro de uma sessão (h2).
		level?: 2 | 3;
		children: Snippet;
	}

	let { title, description, level = 2, children }: Props = $props();
	const headingId = $props.id();
</script>

<section class="panel" aria-labelledby={headingId}>
	<header>
		<svelte:element this={`h${level}`} id={headingId} class="panel-title">
			{title}
		</svelte:element>
		<p>{description}</p>
	</header>

	{@render children()}
</section>

<style>
	.panel {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
		min-width: 0;
		padding: var(--spacing-lg);
		background: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-md);
		box-shadow: var(--regular-shadow);
	}

	header {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.panel-title {
		font: var(--h3);
		color: var(--heading-color);
	}

	p {
		font-size: 0.875rem;
		color: var(--gray);
	}
</style>
