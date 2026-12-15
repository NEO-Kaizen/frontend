<script lang="ts">
	import { resolve } from '$app/paths';
	import type { SlaReportOldestRequest } from '$lib/types/sla-report';
	import { formatDuration } from '$lib/utils/durations';

	const MAX_VISIBLE = 3;

	interface Props {
		requests: SlaReportOldestRequest[];
		// Total em andamento na linha, que pode ser maior que a lista recebida.
		total: number;
		// Etapa ou Status da linha, para o nome acessível do botão.
		rowLabel: string;
		// Só quem acessa a fila abre o detalhe; os demais veem o protocolo em texto.
		canOpenRequest: boolean;
		// Na distribuição o Status atual varia; nas demais linhas ele é redundante.
		showStatus?: boolean;
		onShowAll: () => void;
	}

	let {
		requests,
		total,
		rowLabel,
		canOpenRequest,
		showStatus = false,
		onShowAll
	}: Props = $props();

	const visibleRequests = $derived(requests.slice(0, MAX_VISIBLE));
</script>

{#if requests.length === 0}
	<span>---</span>
{:else}
	<ol class="oldest-list">
		{#each visibleRequests as request (request.protocol)}
			<li>
				{#if canOpenRequest}
					<a href={resolve('/(admin)/fila/[protocolo]', { protocolo: request.protocol })}>
						{request.protocol}
					</a>
				{:else}
					<span class="protocol">{request.protocol}</span>
				{/if}
				<span class="age">há {formatDuration(request.ageMs)}</span>
				{#if showStatus}
					<span class="status">({request.statusName})</span>
				{/if}
			</li>
		{/each}
	</ol>
	{#if total > visibleRequests.length}
		<button
			type="button"
			class="show-all"
			aria-label={`Ver todas as ${total} solicitações de ${rowLabel}`}
			onclick={onShowAll}
		>
			Ver todas ({total})
		</button>
	{/if}
{/if}

<style>
	.oldest-list {
		display: flex;
		flex-direction: column;
		gap: 2px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		flex-wrap: wrap;
		gap: 0 6px;
	}

	a,
	.protocol {
		font-weight: 600;
		white-space: nowrap;
	}

	a {
		color: var(--primary-color);
	}

	a:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.show-all {
		margin-top: 4px;
		padding: 4px 0;
		border: none;
		background: none;
		color: var(--secondary-color);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.show-all:hover {
		text-decoration: underline;
	}

	.show-all:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.age,
	.status {
		color: var(--gray);
	}
</style>
