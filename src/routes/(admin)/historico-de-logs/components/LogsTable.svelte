<!-- Mesmo layout da tabela da Fila Centralizada (SolicitationTable). -->
<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Pagination from '$lib/components/tables/Pagination.svelte';
	import { getActionLabel, getActorLabel } from '$lib/audit/audit-labels';
	import type { AuditHistorySummary } from '$lib/types/audit';

	// Formatadores próprios: precisam fixar o fuso de Brasília (os de `$lib/utils/dates`
	// usam o fuso do ambiente), como a coluna Data da Fila.
	const BRASILIA = 'America/Sao_Paulo';
	const dateFormatter = new Intl.DateTimeFormat('pt-BR', { timeZone: BRASILIA });
	const timeFormatter = new Intl.DateTimeFormat('pt-BR', {
		timeZone: BRASILIA,
		hour: '2-digit',
		minute: '2-digit'
	});

	interface Props {
		logs: AuditHistorySummary[];
		total: number;
		page: number;
		pageSize: number;
		totalPages: number;
		isFetching?: boolean;
		errorMessage?: string;
		canRetry?: boolean;
		emptyTitle?: string;
		emptyMessage?: string;
		onselect: (auditId: number) => void;
		onpagechange: (page: number) => void;
		onretry?: () => void;
	}

	let {
		logs,
		total,
		page,
		pageSize,
		totalPages,
		isFetching = false,
		errorMessage = '',
		canRetry = false,
		emptyTitle = 'Nenhum log encontrado',
		emptyMessage,
		onselect,
		onpagechange,
		onretry
	}: Props = $props();

	const columnCount = 6;

	// Clampa a página ao intervalo real, como na Fila.
	const currentPage = $derived(Math.min(Math.max(page, 1), Math.max(totalPages, 1)));
	const firstVisibleItem = $derived(logs.length > 0 ? (currentPage - 1) * pageSize + 1 : 0);
	const lastVisibleItem = $derived(logs.length > 0 ? Math.min(currentPage * pageSize, total) : 0);

	function actorName(log: AuditHistorySummary): string {
		return getActorLabel(log.actor);
	}
</script>

<div class="table-container" class:is-loading={isFetching} aria-busy={isFetching}>
	<div class="table-scroll">
		<table>
			<thead>
				<tr>
					<th class="id-col">ID</th>
					<th class="tipo-col">TIPO</th>
					<th>AÇÃO</th>
					<th class="usuario-col">OPERADOR</th>
					<th class="data-col">DATA</th>
					<th class="detail-col"><span class="sr-only">Detalhes</span></th>
				</tr>
			</thead>

			<tbody>
				{#if isFetching && logs.length === 0}
					<tr>
						<td colspan={columnCount}>
							<div class="loading-state" role="status" aria-live="polite">
								<p>Carregando logs…</p>
							</div>
						</td>
					</tr>
				{:else if errorMessage}
					<tr>
						<td colspan={columnCount}>
							<div class="error-state" role="alert">
								<p>{errorMessage}</p>
								{#if canRetry && onretry}
									<Button variant="outline" onclick={onretry}>Tentar novamente</Button>
								{/if}
							</div>
						</td>
					</tr>
				{:else if logs.length > 0}
					{#each logs as log (log.audit_id)}
						<tr class="data-row">
							<td class="id-col">#{log.audit_id}</td>
							<td><span class="type-badge">{log.entity_type_label}</span></td>
							<td class="acao">{getActionLabel(log.action_type)}</td>
							<td class="usuario">{actorName(log)}</td>
							<td class="data-col">
								<span class="data-text">
									<span>{dateFormatter.format(new Date(log.occurred_at))}</span>
									<span class="data-time">{timeFormatter.format(new Date(log.occurred_at))}</span>
								</span>
							</td>
							<td class="detail-col">
								<button
									type="button"
									class="detail-button"
									aria-label={`Ver detalhes do log #${log.audit_id}`}
									onclick={() => onselect(log.audit_id)}
								>
									<Icon iconName="visibility" iconSize="md" />
								</button>
							</td>
						</tr>
					{/each}
				{:else}
					<tr>
						<td colspan={columnCount}>
							<div class="empty-state">
								<h3>{emptyTitle}</h3>
								{#if emptyMessage}
									<p>{emptyMessage}</p>
								{/if}
							</div>
						</td>
					</tr>
				{/if}
			</tbody>
		</table>
	</div>
	<div class="table-footer">
		<div class="footer-info">
			{#if isFetching}
				<span class="table-loading" role="status" aria-live="polite">Atualizando…</span>
			{/if}
			<span class="pagination-info">
				Exibindo {firstVisibleItem}–{lastVisibleItem} de {total} entradas
			</span>
		</div>
		<Pagination {currentPage} {totalPages} {onpagechange} />
	</div>
</div>

<style>
	.table-container {
		width: 100%;
		background: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-md);
		box-shadow: var(--regular-shadow);
		overflow: hidden;
	}

	.table-scroll {
		width: 100%;
		overflow-x: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		table-layout: fixed;
		min-width: 900px;
	}

	th {
		padding: var(--spacing-md) var(--spacing-lg);
		text-align: left;
		background: var(--background-color);
		color: var(--gray);
		font: var(--label);
		font-size: 12px;
		text-transform: uppercase;
		white-space: nowrap;
		border-bottom: var(--border-default);
	}

	td {
		padding: var(--spacing-lg);
		border-bottom: var(--border-default);
		color: var(--text-color-primary);
		vertical-align: middle;
		overflow-wrap: anywhere;
	}

	tbody tr:last-child td {
		border-bottom: none;
	}

	.data-row td {
		transition: background-color var(--motion-duration) var(--motion-easing);
	}

	.data-row:hover td,
	.data-row:focus-within td {
		background: var(--background-color);
	}

	.id-col {
		width: 90px;
		color: var(--gray);
		font-variant-numeric: tabular-nums;
	}

	.type-badge {
		display: inline-block;
		padding: 4px 8px;
		border-radius: 4px;
		background: var(--tint);
		color: var(--primary-color);
		font-size: 12px;
		font-weight: 700;
		line-height: 1.2;
	}

	/* Mesma solução da Fila: 120px, padding esquerdo menor e data sem quebra. */
	.data-col {
		width: 120px;
		padding-left: var(--spacing-sm);
		color: var(--gray);
		line-height: 1.4;
	}

	.usuario-col {
		width: 200px;
	}

	.tipo-col {
		width: 200px;
	}

	.detail-col {
		width: 64px;
		padding-inline: var(--spacing-sm);
		text-align: center;
	}

	.data-text {
		display: flex;
		flex-direction: column;
		white-space: nowrap;
	}

	/* Linha secundária (hora, código): mesmo padrão da Fila. */
	.data-time {
		font: var(--paragrafo);
		font-size: 13px;
		color: var(--text-color-secondary);
	}

	.acao,
	.usuario {
		font-weight: 600;
	}

	.detail-button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		padding: 0;
		border: var(--border-default);
		border-radius: var(--radius-sm);
		background: var(--white);
		color: var(--text-color-primary);
		cursor: pointer;
		transition: var(--transition-default);
	}

	.detail-button:hover {
		background-color: var(--tint);
		color: var(--primary-color);
	}

	.detail-button:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		padding: 64px 24px;
		text-align: center;
	}

	.empty-state h3 {
		margin: 0 0 var(--spacing-xs);
		font: var(--h3);
		color: var(--heading-color);
	}

	.empty-state p {
		margin: 0;
		max-width: 450px;
		font: var(--paragrafo);
		color: var(--gray);
	}

	.loading-state,
	.error-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--spacing-sm);
		padding: var(--spacing-xl) 24px;
		text-align: center;
	}

	.loading-state p,
	.error-state p {
		margin: 0;
		font: var(--paragrafo);
		color: var(--gray);
	}

	.error-state p {
		color: var(--status-red);
	}

	.table-container.is-loading tbody {
		opacity: 0.55;
		transition: opacity 120ms ease;
	}

	.table-container.is-loading {
		cursor: progress;
	}

	.footer-info {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);
	}

	.table-loading {
		font: var(--label);
		color: var(--secondary-color);
	}

	.table-footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: var(--spacing-md) var(--spacing-lg);
		background: var(--white);
		border-top: var(--border-default);
	}

	.pagination-info {
		font: var(--label);
		color: var(--gray);
	}

	@media (prefers-reduced-motion: reduce) {
		.data-row td {
			transition: none;
		}
	}
</style>
