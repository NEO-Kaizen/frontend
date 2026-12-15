<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Button from '$lib/components/Button.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import { formatShortDate, formatShortTime } from '$lib/utils/dates';
	import { statusToneClass } from '$lib/utils/status';
	import type { RequestPriority, RequestSummary } from '$lib/types/request';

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
		<dl class="summary">
			<div class="summary-item summary-item--wide">
				<dt>Demanda</dt>
				<dd>{demandTitle}</dd>
			</div>

			<div class="summary-item">
				<dt>Processo</dt>
				<dd>{request.processName}</dd>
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

		<div class="actions">
			<Button variant="outline" onclick={onclose}>Fechar</Button>
			<a class="detail-link" href={detailHref} onclick={onclose}>Abrir detalhe completo</a>
		</div>
	</div>
</Modal>

<style>
	.quick-view {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-lg);
	}

	.summary {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--spacing-md);
		margin: 0;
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
