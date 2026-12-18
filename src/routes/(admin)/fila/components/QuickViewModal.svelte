<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Button from '$lib/components/Button.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import { getInternalRequest } from '$lib/services/request.service';
	import { formatShortDate, formatShortTime } from '$lib/utils/dates';
	import { statusToneClass } from '$lib/utils/status';
	import type { InternalRequestDetail, RequestPriority, RequestSummary } from '$lib/types/request';

	interface Props {
		request: RequestSummary;
		onclose: () => void;
	}

	let { request, onclose }: Props = $props();

	const statuses = $derived(page.data.portalConfig.statuses);
	const detailHref = $derived(
		resolve('/(admin)/fila/[protocolo]', { protocolo: request.protocol })
	);

	const demandTitle = $derived(request.demandTitle ?? request.processName);

	type Tab = 'geral' | 'detalhes';
	let activeTab = $state<Tab>('geral');
	let detail = $state<InternalRequestDetail | null>(null);
	let isLoadingDetail = $state(false);
	let detailError = $state<string | null>(null);

	async function loadDetail(): Promise<void> {
		if (detail || isLoadingDetail) return;

		isLoadingDetail = true;
		detailError = null;

		const result = await getInternalRequest(request.protocol);

		if (!result.ok) {
			detailError = result.error.message;
			isLoadingDetail = false;
			return;
		}

		detail = result.data;
		isLoadingDetail = false;
	}

	function selectTab(tab: Tab): void {
		activeTab = tab;
		if (tab === 'detalhes') void loadDetail();
	}

	function priorityClass(priority: RequestPriority | null): string {
		switch (priority) {
			case 'Crítica':
				return 'critica';
			case 'Alta':
				return 'alta';
			case 'Média':
				return 'media';
			case 'Baixa':
				return 'baixa';
			default:
				return 'nenhuma';
		}
	}
</script>

<Modal title={`Solicitação #${request.protocol}`} trapFocus {onclose}>
	<div class="quick-view">
		<div class="tabs" role="tablist" aria-label="Seções da solicitação">
			<button
				type="button"
				role="tab"
				id="quick-view-tab-geral"
				class="tab"
				class:active={activeTab === 'geral'}
				aria-selected={activeTab === 'geral'}
				aria-controls="quick-view-panel-geral"
				onclick={() => selectTab('geral')}
			>
				Geral
			</button>
			<button
				type="button"
				role="tab"
				id="quick-view-tab-detalhes"
				class="tab"
				class:active={activeTab === 'detalhes'}
				aria-selected={activeTab === 'detalhes'}
				aria-controls="quick-view-panel-detalhes"
				onclick={() => selectTab('detalhes')}
			>
				Detalhes
			</button>
		</div>

		{#if activeTab === 'geral'}
			<div id="quick-view-panel-geral" role="tabpanel" aria-labelledby="quick-view-tab-geral">
				<dl class="summary">
					<div class="summary-item summary-item--wide">
						<dt>Demanda</dt>
						<dd>{demandTitle}</dd>
					</div>

					<div class="summary-item">
						<dt>Prioridade</dt>
						<dd>
							<span class="prioridade {priorityClass(request.priority)}">
								{request.priority?.toUpperCase() ?? 'NENHUMA'}
							</span>
						</dd>
					</div>

					<div class="summary-item">
						<dt>Status</dt>
						<dd>
							<span class="status {statusToneClass(request.status, statuses)}">
								<span class="status-dot"></span>
								{request.status}
							</span>
						</dd>
					</div>

					<div class="summary-item">
						<dt>Responsável</dt>
						<dd>{request.assignee ?? 'Sem responsável'}</dd>
					</div>

					<div class="summary-item">
						<dt>Solicitante</dt>
						<dd>{request.requesterName}</dd>
					</div>

					<div class="summary-item">
						<dt>Data de criação</dt>
						<dd>
							{formatShortDate(request.createdAt)}
							<span class="time">às {formatShortTime(request.createdAt)}</span>
						</dd>
					</div>
				</dl>
			</div>
		{:else}
			<div id="quick-view-panel-detalhes" role="tabpanel" aria-labelledby="quick-view-tab-detalhes">
				{#if isLoadingDetail}
					<p class="state-message" role="status" aria-live="polite">Carregando detalhes...</p>
				{:else if detailError}
					<div class="state-message state-message--error" role="alert">
						<p>{detailError}</p>
						<Button variant="outline" onclick={() => void loadDetail()}>Tentar novamente</Button>
					</div>
				{:else if detail}
					<dl class="summary summary--single">
						<div class="summary-item">
							<dt>Descrição da necessidade</dt>
							<dd class="multiline">{detail.demand.description || '-'}</dd>
						</div>

						<div class="summary-item">
							<dt>Justificativa da solicitação</dt>
							<dd class="multiline">{detail.demand.justification || '-'}</dd>
						</div>
					</dl>
				{/if}
			</div>
		{/if}

		<div class="actions">
			<Button variant="outline" onclick={onclose}>Fechar</Button>
			<a class="detail-link" href={detailHref} onclick={onclose}>Abrir solicitação</a>
		</div>
	</div>
</Modal>

<style>
	.quick-view {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-lg);
	}

	.tabs {
		display: flex;
		gap: var(--spacing-xs);
		border-bottom: var(--border-default);
	}

	.tab {
		padding: var(--spacing-sm) var(--spacing-md);
		border: none;
		border-bottom: 2px solid transparent;
		background: none;
		color: var(--gray);
		font: var(--label);
		cursor: pointer;
		margin-bottom: -1px;
	}

	.tab:hover {
		color: var(--text-color-primary);
	}

	.tab.active {
		color: var(--primary-color);
		border-bottom-color: var(--primary-color);
	}

	.tab:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
		border-radius: var(--radius-xs);
	}

	.summary {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--spacing-md);
		margin: 0;
	}

	.summary--single {
		grid-template-columns: 1fr;
	}

	.summary-item {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.summary-item--wide {
		grid-column: 1 / -1;
	}

	.summary-item dt {
		color: var(--gray);
		font: var(--label);
		font-size: 11px;
		text-transform: uppercase;
	}

	.summary-item dd {
		margin: 0;
		color: var(--text-color-primary);
		font: var(--paragrafo);
		word-break: break-word;
	}

	.multiline {
		white-space: pre-wrap;
	}

	.time {
		color: var(--gray);
	}

	.prioridade {
		display: inline-block;
		padding: 4px 8px;
		border-radius: 4px;
		font-size: 12px;
		font-weight: 700;
		line-height: 1;
		white-space: nowrap;
	}

	.prioridade.critica {
		color: var(--status-red);
		background: var(--status-red-bg);
	}

	.prioridade.alta {
		color: var(--status-yellow);
		background: var(--status-yellow-bg);
	}

	.prioridade.media {
		color: var(--status-blue);
		background: var(--status-blue-bg);
	}

	.prioridade.baixa {
		color: var(--status-neutral);
		background: var(--status-neutral-bg);
	}

	.prioridade.nenhuma {
		color: var(--status-neutral);
		background: var(--status-neutral-bg);
	}

	.status {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 12px;
		font-weight: 600;
	}

	.status-dot {
		width: 6px;
		height: 6px;
		border-radius: 50%;
		flex-shrink: 0;
	}

	.status.status-blue {
		color: var(--status-blue);
	}
	.status.status-blue .status-dot {
		background: var(--status-blue);
	}

	.status.status-green {
		color: var(--status-green);
	}
	.status.status-green .status-dot {
		background: var(--status-green);
	}

	.status.status-red {
		color: var(--status-red);
	}
	.status.status-red .status-dot {
		background: var(--status-red);
	}

	.status.status-yellow {
		color: var(--status-yellow);
	}
	.status.status-yellow .status-dot {
		background: var(--status-yellow);
	}

	.status.status-neutral {
		color: var(--status-neutral);
	}
	.status.status-neutral .status-dot {
		background: var(--status-neutral);
	}

	.state-message {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--spacing-sm);
		margin: 0;
		color: var(--gray);
		font: var(--paragrafo);
	}

	.state-message p {
		margin: 0;
	}

	.state-message--error {
		color: var(--status-red);
	}

	.actions {
		display: flex;
		justify-content: flex-end;
		gap: var(--spacing-sm);
	}

	.detail-link {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--spacing-sm);
		padding: var(--spacing-sm) var(--spacing-md);
		border: 1px solid var(--primary-color);
		border-radius: 12px;
		background-color: var(--primary-color);
		color: var(--on-primary);
		font: var(--button);
		text-decoration: none;
		transition: var(--transition-default);
	}

	.detail-link:hover {
		opacity: 0.9;
	}

	.detail-link:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	@media (max-width: 480px) {
		.summary {
			grid-template-columns: 1fr;
		}

		.actions {
			flex-direction: column-reverse;
		}

		.actions :global(button),
		.detail-link {
			width: 100%;
		}
	}
</style>
