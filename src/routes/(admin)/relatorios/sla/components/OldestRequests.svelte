<script lang="ts">
	import { resolve } from '$app/paths';
	import type { SlaReportOldestRequest } from '$lib/types/sla-report';
	import { formatDuration } from '$lib/utils/durations';

	interface Props {
		requests: SlaReportOldestRequest[];
		// Só quem acessa a fila abre o detalhe; os demais veem o protocolo em texto.
		canOpenRequest: boolean;
		// Na distribuição o Status atual varia; nas demais linhas ele é redundante.
		showStatus?: boolean;
	}

	let { requests, canOpenRequest, showStatus = false }: Props = $props();
</script>

{#if requests.length === 0}
	<span>---</span>
{:else}
	<ol class="oldest-list">
		{#each requests as request (request.protocol)}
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

	.age,
	.status {
		color: var(--gray);
	}
</style>
