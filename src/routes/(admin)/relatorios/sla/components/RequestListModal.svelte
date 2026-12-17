<script lang="ts">
	import { resolve } from '$app/paths';
	import Modal from '$lib/components/Modal.svelte';
	import type { SlaReportCurrent } from '$lib/types/sla-report';
	import { formatDateTime } from '$lib/utils/dates';
	import { formatDuration } from '$lib/utils/durations';
	import ReportTable from './ReportTable.svelte';

	interface Props {
		rowLabel: string;
		// Situação atual da linha: total em andamento e as mais antigas (o backend
		// manda no máximo 5, da mais antiga para a mais nova).
		current: SlaReportCurrent;
		canOpenRequest: boolean;
		onclose: () => void;
	}

	let { rowLabel, current, canOpenRequest, onclose }: Props = $props();

	const shown = $derived(current.oldest.length);
	const summary = $derived(
		shown < current.count
			? `Mostrando ${shown === 1 ? 'a mais antiga' : `as ${shown} mais antigas`} de ${current.count} em andamento.`
			: `${current.count === 1 ? '1 solicitação' : `${current.count} solicitações`}, da mais antiga para a mais nova.`
	);
</script>

<Modal title={`Em andamento: ${rowLabel}`} size="lg" trapFocus {onclose}>
	<div class="request-list">
		{#if shown === 0}
			<p role="status">Nenhuma solicitação em andamento agora.</p>
		{:else}
			<p class="summary">{summary}</p>

			<ReportTable caption={`Solicitações em andamento: ${rowLabel}`}>
				<thead>
					<tr>
						<th scope="col">Protocolo</th>
						<th scope="col">Status</th>
						<th scope="col">Desde</th>
						<th scope="col" class="numeric">Tempo parado</th>
					</tr>
				</thead>
				<tbody>
					{#each current.oldest as request (request.protocol)}
						<tr>
							<th scope="row">
								{#if canOpenRequest}
									<a href={resolve('/(admin)/fila/[protocolo]', { protocolo: request.protocol })}>
										{request.protocol}
									</a>
								{:else}
									{request.protocol}
								{/if}
							</th>
							<td>{request.statusName}</td>
							<td>{formatDateTime(request.enteredAt)}</td>
							<td class="numeric">{formatDuration(request.ageMs)}</td>
						</tr>
					{/each}
				</tbody>
			</ReportTable>
		{/if}
	</div>
</Modal>

<style>
	.request-list {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
	}

	.summary {
		color: var(--gray);
	}

	a {
		color: var(--primary-color);
		white-space: nowrap;
	}

	a:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}
</style>
