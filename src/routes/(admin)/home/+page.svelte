<script lang="ts">
	import Banner from '$lib/components/layout/Banner.svelte';
	import SolicitationTable from '$lib/components/tables/SolicitationTable.svelte';
	import RequestRowActions from '$lib/components/RequestRowActions.svelte';
	import { listQueueRequests } from '$lib/services/request.service';
	import { exportInternalRequestPdf } from '$lib/services/request-pdf.service';
	import { notifyError } from '$lib/utils/feedback';
	import { startDownload } from '$lib/utils/download';
	import { SvelteSet } from 'svelte/reactivity';
	import { can, canExportInternalPdf } from '$lib/services/access.service';
	import type { QueueResponse } from '$lib/types/queue';
	import type { RequestSummary } from '$lib/types/request';
	import type { Result } from '$lib/types/result';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let fetchedResult = $state<Result<QueueResponse> | null>(null);
	let currentPage = $state(1);
	let isFetching = $state(false);
	let requestToken = 0;
	const canExportPdf = $derived(canExportInternalPdf(data.user));
	const exportingProtocols = new SvelteSet<string>();

	const isOwnQueue = $derived(
		can('queue:read', 'assigned', data.user) && !can('queue:read', 'all', data.user)
	);

	let result = $derived(fetchedResult ?? data.result);
	let userName = $derived(data.user?.name ?? 'Usuário');

	let sectionTitle = $derived(
		isOwnQueue ? 'Minha fila de solicitações' : 'Fila geral — solicitações sem responsável'
	);

	let emptyTitle = $derived(
		isOwnQueue
			? 'Nenhuma solicitação na sua fila'
			: 'Nenhuma solicitação sem responsável na fila geral'
	);

	let emptyMessage = $derived(
		isOwnQueue
			? 'Não há solicitações atribuídas a você no momento.'
			: 'Não há solicitações pendentes de atribuição no momento.'
	);

	let bannerDescription = $derived.by(() => {
		if (!result.ok) {
			return isOwnQueue
				? 'Não foi possível carregar o total de solicitações da sua fila.'
				: 'Não foi possível carregar o total de solicitações da fila geral.';
		}

		const total = result.data.total;
		const noun = total === 1 ? 'solicitação' : 'solicitações';

		if (isOwnQueue) {
			return `Você tem ${total} ${noun} na sua fila.`;
		}

		return `Há ${total} ${noun} sem responsável na fila geral.`;
	});

	async function fetchTable(pageNumber: number) {
		const token = ++requestToken;

		isFetching = true;

		const next = await listQueueRequests({
			page: pageNumber,
			pageSize: data.pageSize,
			assigneeId: data.assigneeId
		});

		if (token !== requestToken) {
			return;
		}

		fetchedResult = next;
		currentPage = pageNumber;
		isFetching = false;
	}

	async function handleExportPdf(protocol: string): Promise<void> {
		if (!canExportPdf || isFetching || exportingProtocols.has(protocol)) return;

		exportingProtocols.add(protocol);

		try {
			const result = await exportInternalRequestPdf(protocol);

			if (!result.ok) {
				notifyError(result.error.message);
				return;
			}

			startDownload(result.data.blob, result.data.filename);
		} finally {
			exportingProtocols.delete(protocol);
		}
	}
</script>

<svelte:head>
	<title>Home Administrativa - {data.portalConfig.platformName}</title>
</svelte:head>

<div class="content-container dashboard">
	<Banner titulo={`Bem-vindo de volta, ${userName}`} descricao={bannerDescription} />

	<section class="table-section">
		<h2>{sectionTitle}</h2>

		<SolicitationTable
			page={currentPage}
			{result}
			{isFetching}
			showMonitoring={false}
			{canExportPdf}
			{exportingProtocols}
			onExportPdf={handleExportPdf}
			detailRoute="/(admin)/fila/[protocolo]"
			{emptyTitle}
			{emptyMessage}
			onretry={() => void fetchTable(currentPage)}
			onpagechange={(nextPage) => void fetchTable(nextPage)}
		>
			{#snippet rowActions(request: RequestSummary)}
				<RequestRowActions protocol={request.protocol} />
			{/snippet}
		</SolicitationTable>
	</section>
</div>

<style>
	.dashboard {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xl);
		width: 100%;
		padding-bottom: var(--spacing-xl);
	}

	.table-section {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
	}

	.table-section h2 {
		font: var(--h3);
		color: var(--heading-color);
		margin: 0;
	}
</style>
