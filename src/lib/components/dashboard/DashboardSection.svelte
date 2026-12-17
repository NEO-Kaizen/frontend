<script lang="ts">
	import type { Snippet } from 'svelte';

	// Sessão do dashboard (ex.: Visão geral, Diagnóstico operacional). `level`
	// permite subseções (h3) sem pular níveis de título. `notice` destaca uma
	// regra de leitura, como "não segue os filtros".
	interface Props {
		title: string;
		description: string;
		notice?: string;
		level?: 2 | 3;
		children: Snippet;
	}

	let { title, description, notice, level = 2, children }: Props = $props();
	const headingId = $props.id();
</script>

<section class="dashboard-section" aria-labelledby={headingId}>
	<header>
		<svelte:element this={`h${level}`} id={headingId} class="section-title">
			{title}
		</svelte:element>
		<p>{description}</p>
		{#if notice}
			<p class="notice">{notice}</p>
		{/if}
	</header>

	{@render children()}
</section>

<style>
	.dashboard-section {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
	}

	header {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.section-title {
		font: var(--h3);
		color: var(--heading-color);
	}

	p {
		font-size: 0.875rem;
		color: var(--gray);
	}

	.notice {
		align-self: flex-start;
		padding: 2px 10px;
		color: var(--primary-color);
		background: var(--status-blue-bg);
		border-radius: 999px;
	}
</style>
