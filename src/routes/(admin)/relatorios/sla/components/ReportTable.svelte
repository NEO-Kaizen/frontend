<script lang="ts">
	import type { Snippet } from 'svelte';

	// Moldura visual comum às tabelas do relatório: o conteúdo (thead/tbody)
	// vem do componente que a usa.
	interface Props {
		caption: string;
		children: Snippet;
	}

	let { caption, children }: Props = $props();
</script>

<div class="table-wrapper">
	<table class="report-table">
		<caption class="sr-only">{caption}</caption>
		{@render children()}
	</table>
</div>

<style>
	.table-wrapper {
		overflow-x: auto;
	}

	.report-table {
		width: 100%;
		border-collapse: collapse;
		font-family: var(--font-inter);
		font-size: 13px;
	}

	.report-table :global(th),
	.report-table :global(td) {
		padding: 10px 12px;
		border-bottom: 1px solid var(--white-gray);
		text-align: left;
		vertical-align: top;
	}

	.report-table :global(thead th) {
		background: var(--background-color, #f9fafb);
		color: var(--secondary-color);
		white-space: nowrap;
	}

	.report-table :global(tbody th) {
		font-weight: 600;
		color: var(--black);
	}

	.report-table :global(tbody td) {
		color: var(--secondary-color);
	}

	.report-table :global(.numeric) {
		text-align: right;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}

	.report-table :global(tbody tr:last-child th),
	.report-table :global(tbody tr:last-child td) {
		border-bottom: none;
	}
</style>
