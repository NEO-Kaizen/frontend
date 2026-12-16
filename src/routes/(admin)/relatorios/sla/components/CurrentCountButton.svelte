<script lang="ts">
	interface Props {
		// Solicitações em andamento agora na linha.
		count: number;
		// Etapa ou Status da linha, para o nome acessível do botão.
		rowLabel: string;
		onclick: () => void;
	}

	let { count, rowLabel, onclick }: Props = $props();

	const label = $derived(
		`Ver ${count} ${count === 1 ? 'solicitação' : 'solicitações'} em andamento em ${rowLabel}`
	);
</script>

{#if count === 0}
	<span>0</span>
{:else}
	<button type="button" class="count-button" aria-label={label} title="Ver solicitações" {onclick}>
		{count}
	</button>
{/if}

<style>
	.count-button {
		/* Margem negativa: o número fica alinhado com os que não são botão. */
		margin: 0 -4px;
		padding: 2px 4px;
		border: none;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--secondary-color);
		font: inherit;
		font-weight: 700;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}

	.count-button:hover {
		background: var(--tint);
	}

	.count-button:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}
</style>
