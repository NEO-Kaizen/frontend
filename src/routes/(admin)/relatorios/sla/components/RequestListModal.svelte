<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import Button from '$lib/components/Button.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import Pagination from '$lib/components/tables/Pagination.svelte';
	import { loadSlaReportRequests } from '$lib/services/sla-report.service';
	import type { Result } from '$lib/types/result';
	import type {
		SlaReportQuery,
		SlaReportRequestsPage,
		SlaReportRowRef
	} from '$lib/types/sla-report';
	import { formatDateTime } from '$lib/utils/dates';
	import { formatDuration } from '$lib/utils/durations';
	import ReportTable from './ReportTable.svelte';

	const PAGE_SIZE = 10;

	interface Props {
		// Montado a cada abertura: linha e filtros não mudam com o modal aberto.
		row: SlaReportRowRef;
		rowLabel: string;
		filters: SlaReportQuery;
		canOpenRequest: boolean;
		onclose: () => void;
	}

	let { row, rowLabel, filters, canOpenRequest, onclose }: Props = $props();

	let currentPage = $state(1);
	let isLoading = $state(true);
	let result = $state.raw<Result<SlaReportRequestsPage> | null>(null);
	let lastRequestId = 0;

	async function loadPage(page: number): Promise<void> {
		const requestId = ++lastRequestId;
		currentPage = page;
		isLoading = true;

		const response = await loadSlaReportRequests({ row, filters, page, pageSize: PAGE_SIZE });

		// Só a última página pedida vale, mesmo que as respostas cheguem fora de ordem.
		if (requestId !== lastRequestId) return;

		result = response;
		if (response.ok) currentPage = response.data.page;
		isLoading = false;
	}

	onMount(() => void loadPage(1));
</script>

<Modal title={`Em andamento: ${rowLabel}`} size="lg" trapFocus {onclose}>
	<div class="request-list" aria-busy={isLoading}>
		{#if result === null}
			<p role="status">Carregando solicitações…</p>
		{:else if !result.ok}
			<div class="error" role="alert">
				<p>{result.error.message}</p>
				<!-- Como na tela principal: repetir não muda permissão (403) nem filtro inválido. -->
				{#if ![400, 403, 422].includes(result.error.status ?? 0)}
					<Button variant="outline" loading={isLoading} onclick={() => void loadPage(currentPage)}>
						Tentar novamente
					</Button>
				{/if}
			</div>
		{:else if result.data.items.length === 0}
			<p role="status">Nenhuma solicitação em andamento agora.</p>
		{:else}
			<p class="summary" role="status">
				{result.data.total === 1 ? '1 solicitação' : `${result.data.total} solicitações`}, da mais
				antiga para a mais nova.
			</p>

			<div class:is-loading={isLoading}>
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
						{#each result.data.items as request (request.protocol)}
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
			</div>

			{#if result.data.totalPages > 1}
				<Pagination
					{currentPage}
					totalPages={result.data.totalPages}
					onpagechange={(page) => void loadPage(page)}
				/>
			{/if}
		{/if}
	</div>
</Modal>

<style>
	.request-list,
	.error {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
	}

	.error {
		align-items: flex-start;
	}

	.summary {
		color: var(--gray);
	}

	.is-loading {
		opacity: 0.6;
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
