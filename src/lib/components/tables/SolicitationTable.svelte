<!-- Componente global: usado em /acompanhar, /fila e /home -->
<script lang="ts">
	import foundImg from '$lib/assets/SolicitationIllustration.svg';
	import Pagination from './Pagination.svelte';
	import Button from '$lib/components/Button.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import { formatShortDate, formatShortTime } from '$lib/utils/dates';
	import { statusToneClass } from '$lib/utils/status';
	import { resolveApiAssetUrl } from '$lib/utils/api-assets';
	import { getInitials } from '$lib/utils/user';
	import type { PaginatedResponse, RequestSummary } from '$lib/types/request';
	import type { QueueMonitoring } from '$lib/types/queue';
	import { formatDuration } from '$lib/utils/durations';
	import {
		monitoringReasonLabels,
		slaStateLabel,
		slaVisualState
	} from '$lib/utils/queue-monitoring';
	import type { Result } from '$lib/types/result';
	import { resolve } from '$app/paths';
	import { page as appPage } from '$app/state';
	import { SvelteSet } from 'svelte/reactivity';
	import type { Snippet } from 'svelte';
	import ExportPdfButton from '$lib/components/ExportPdfButton.svelte';

	const statuses = $derived(appPage.data.portalConfig.statuses);

	// União literal estreita: evita o falso-positivo RouteId × resolve() documentado.
	type DetailRoute = '/(public)/acompanhar/[protocolo]' | '/(admin)/fila/[protocolo]';

	type Props = {
		page: number;
		result: Result<
			PaginatedResponse<RequestSummary & { monitoring?: QueueMonitoring | null }>
		> | null;
		isFetching: boolean;
		detailRoute?: DetailRoute;
		emptyTitle?: string;
		emptyMessage?: string;
		/** Sinais de SLA da RF01; perfis sem monitoramento recebem a fila comum. */
		showMonitoring?: boolean;
		onretry?: () => void;
		onpagechange: (page: number) => void;
		onselect?: (request: RequestSummary) => void;
		// Coluna opcional "Ações" (RF09: Baixar anexos) — usada em /acompanhar,
		// /fila e /home. Sem o snippet a tabela mantém as colunas originais.
		rowActions?: Snippet<[RequestSummary]>;
		canExportPdf?: boolean;
		exportingProtocols?: ReadonlySet<string>;
		onExportPdf?: (protocol: string) => void;
	};

	let {
		page,
		result = null,
		isFetching = false,
		detailRoute = '/(public)/acompanhar/[protocolo]',
		emptyTitle = 'Nenhuma solicitação encontrada',
		emptyMessage,
		showMonitoring = true,
		onretry,
		onpagechange,
		onselect,
		rowActions,
		canExportPdf = false,
		exportingProtocols = new Set<string>(),
		onExportPdf
	}: Props = $props();

	const showPdfExport = $derived(canExportPdf && onExportPdf !== undefined);
	const columnCount = $derived((rowActions ? 8 : 7) + (showPdfExport ? 1 : 0));

	const tableId = $props.id();

	// Linhas com o detalhe "Mapeador" aberto, indexadas pelo protocolo.
	const expandedRows = new SvelteSet<string>();

	// Elementos com interação própria dentro da linha: o clique neles não abre
	// a solicitação (o link já navega; botões e menu têm a própria ação). As
	// células de chevron e ações também entram: o preenchimento em volta do
	// botão não deve navegar.
	const INTERACTIVE_SELECTOR =
		'a, button, input, select, textarea, label, summary, details, [role="menu"], [role="button"], [role="link"], [contenteditable="true"], td.expand-col, td.actions-col, td.pdf-action-col';

	function toggleDetails(protocol: string): void {
		if (expandedRows.has(protocol)) expandedRows.delete(protocol);
		else expandedRows.add(protocol);
	}

	function handleRowClick(event: MouseEvent, protocol: string): void {
		const target = event.target as Element | null;
		if (target?.closest(INTERACTIVE_SELECTOR)) return;

		if (event.ctrlKey || event.metaKey) {
			window.open(resolve(detailRoute, { protocolo: protocol }), '_blank', 'noopener');
			return;
		}
		void goto(resolve(detailRoute, { protocolo: protocol }));
	}

	const results = $derived(result?.ok ? result.data.data : []);
	// A RF01 só exibe sinais na fila interna; a regra de retry é a da homolog.
	const internalQueue = $derived(detailRoute === '/(admin)/fila/[protocolo]');
	const canRetry = $derived(result?.ok === false && result.error.retryable === true);
	const totalPages = $derived(result?.ok ? result.data.totalPages : 0);
	const totalItems = $derived(result?.ok ? result.data.total : 0);
	// Clampa a página pedida ao intervalo real, protegendo o rodapé de valores
	// como "Exibindo 491–14" quando a URL traz uma página fora do range.
	const currentPage = $derived(Math.min(Math.max(page, 1), Math.max(totalPages, 1)));
	const firstVisibleItem = $derived(
		result?.ok && results.length > 0 ? (currentPage - 1) * result.data.pageSize + 1 : 0
	);
	const lastVisibleItem = $derived(
		result?.ok && results.length > 0
			? Math.min(currentPage * result.data.pageSize, result.data.total)
			: 0
	);
</script>

<div class="table-container" class:is-loading={isFetching} aria-busy={isFetching}>
	<div class="table-scroll">
		<table>
			<thead>
				<tr>
					<th class="expand-col"><span class="sr-only">Detalhes</span></th>
					<th class="data-col">DATA</th>
					<th class="solicitante-col">SOLICITANTE</th>
					{#if showPdfExport}
						<th class="pdf-action-col"><span class="sr-only">Exportar PDF</span></th>
					{/if}
					<th>TÍTULO/PROTOCOLO</th>
					<th class="status-col">STATUS</th>
					<th class="responsavel-col">RESPONSÁVEL</th>
					<th class="prioridade-col">PRIORIDADE</th>
					{#if rowActions}
						<th class="actions-col">AÇÕES</th>
					{/if}
				</tr>
			</thead>

			<tbody>
				{#if isFetching && results.length === 0}
					<tr>
						<td colspan={columnCount}>
							<div class="loading-state" role="status" aria-live="polite">
								<p>Carregando solicitações…</p>
							</div>
						</td>
					</tr>
				{:else if result === null}
					<tr>
						<td colspan={columnCount}>
							<div class="empty-state">
								<img
									class="empty-illustration"
									src={foundImg}
									alt="Nenhuma solicitação consultada"
								/>

								<h3>Nenhuma solicitação consultada</h3>
								<p>
									Preencha um ou ambos os campos acima e clique em "Consultar Protocolo" para
									visualizar os resultados.
								</p>
							</div>
						</td>
					</tr>
				{:else if !result.ok}
					<tr>
						<td colspan={columnCount}>
							<div class="error-state" role="alert">
								<p>{result.error.message}</p>
								{#if canRetry}
									<Button variant="outline" onclick={() => (onretry ? onretry() : invalidateAll())}>
										Tentar novamente
									</Button>
								{/if}
							</div>
						</td>
					</tr>
				{:else if results.length > 0}
					{#each results as request (request.protocol)}
						{@const isExpanded = expandedRows.has(request.protocol)}
						{@const detailsId = `${tableId}-details-${request.protocol}`}
						{@const requesterAvatarUrl = resolveApiAssetUrl(request.requesterAvatarUrl)}
						<!-- O link em TÍTULO/PROTOCOLO é a via de teclado e leitor de tela;
						     o clique na linha inteira é só um atalho para o mouse. -->
						<tr
							class="data-row"
							class:is-expanded={isExpanded}
							onclick={(event) => handleRowClick(event, request.protocol)}
						>
							<td class="expand-col">
								<button
									type="button"
									class="expand-btn"
									class:expanded={isExpanded}
									aria-expanded={isExpanded}
									aria-controls={isExpanded ? detailsId : undefined}
									aria-label={(isExpanded ? 'Ocultar' : 'Ver') +
										` mapeador da solicitação ${request.protocol}`}
									title={isExpanded ? 'Ocultar mapeador' : 'Ver mapeador'}
									onclick={() => toggleDetails(request.protocol)}
								>
									<Icon iconName="chevronDown" iconSize="md" />
								</button>
							</td>

							<td class="data-col">
								<span class="data-text">
									<span>{formatShortDate(request.createdAt)}</span>
									<span class="data-time">{formatShortTime(request.createdAt)}</span>
								</span>
							</td>

							<td>
								<div class="solicitante">
									<!-- Mesmo padrão do UsersTable (Gerenciar Usuários): foto ou iniciais. -->
									<div class="avatar">
										{#if requesterAvatarUrl}
											<img src={requesterAvatarUrl} alt="" aria-hidden="true" />
										{:else}
											<span aria-hidden="true">{getInitials(request.requesterName)}</span>
										{/if}
									</div>
									<span class="solicitante-name" title={request.requesterName}
										>{request.requesterName}</span
									>
								</div>
							</td>

							{#if showPdfExport}
								<td class="pdf-action-col">
									<ExportPdfButton
										iconOnly
										ariaLabel={`Exportar PDF da solicitação ${request.protocol}`}
										loading={exportingProtocols.has(request.protocol)}
										disabled={isFetching || exportingProtocols.has(request.protocol)}
										onExport={() => onExportPdf?.(request.protocol)}
									/>
								</td>
							{/if}

							<td>
								{#if onselect}
									<div class="row-link">
										<span class="processo">{request.demandTitle ?? request.processName}</span>
										<button
											type="button"
											class="protocolo-action"
											aria-haspopup="dialog"
											onclick={() => onselect(request)}
										>
											<Icon iconName="visibility" iconSize="sm" />
											<span class="protocolo">#{request.protocol}</span>
										</button>
									</div>
								{:else}
									<a class="row-link" href={resolve(detailRoute, { protocolo: request.protocol })}>
										<span class="processo">{request.demandTitle ?? request.processName}</span>
										<span class="protocolo">#{request.protocol}</span>
									</a>
								{/if}

								{#if internalQueue && showMonitoring && request.monitoring}
									{@const signal = request.monitoring}
									{@const estado = slaVisualState(signal)}
									<details class="sla-monitoring">
										<summary>
											<span class="sla-monitoring__state" data-state={estado}
												>{slaStateLabel(signal)}</span
											>{#if signal.isStopped === true}<span class="sla-monitoring__stopped">
													&nbsp;· Parada</span
												>{/if}
										</summary>
										<dl class="sla-monitoring__facts">
											<dt>Ordem de entrada</dt>
											<dd>
												{Number.isSafeInteger(signal.entryOrder) && signal.entryOrder > 0
													? signal.entryOrder
													: '—'}
											</dd>
											<dt>Idade</dt>
											<dd>{formatDuration(signal.ageMilliseconds)}</dd>
											<dt>Sem movimentação</dt>
											<dd>{formatDuration(signal.idleMilliseconds)}</dd>
										</dl>
										{#if signal.slaState === 'unavailable'}
											<div class="sla-monitoring__reasons">
												<p class="sla-monitoring__reasons-title">Monitoramento indisponível</p>
												<p>Não foi possível consultar o prazo no momento.</p>
											</div>
										{:else if signal.isSlaOverdue === null}
											<div class="sla-monitoring__reasons">
												<p class="sla-monitoring__reasons-title">Motivo da indeterminação</p>
												{#if signal.slaReasons?.length}
													<ul>
														{#each signal.slaReasons as reason (reason.code + (reason.stage ?? '') + (reason.policyVersion ?? ''))}
															<li>{monitoringReasonLabels[reason.code] ?? reason.label}</li>
														{/each}
													</ul>
												{:else}
													<p>Motivo não disponível.</p>
												{/if}
											</div>
										{/if}
									</details>
								{:else if internalQueue && showMonitoring && request.monitoring === null}
									<div class="sla-monitoring sla-monitoring--empty">
										Monitoramento não aplicável
									</div>
								{/if}
							</td>

							<td>
								<span class="status {statusToneClass(request.status, statuses)}">
									<span class="status-dot"></span>
									{request.status}
								</span>
							</td>

							<td class="responsavel">{request.assignee ?? '-'}</td>

							<td class="prioridade-col">
								<span
									class="prioridade"
									class:critica={request.priority === 'Crítica'}
									class:alta={request.priority === 'Alta'}
									class:media={request.priority === 'Média'}
									class:baixa={request.priority === 'Baixa'}
								>
									{request.priority?.toUpperCase() ?? '-'}
								</span>
							</td>

							{#if rowActions}
								<td class="actions-col">{@render rowActions(request)}</td>
							{/if}
						</tr>

						{#if isExpanded}
							<tr class="details-row" id={detailsId}>
								<td colspan={columnCount}>
									<dl class="details">
										<div class="details-item">
											<dt>Mapeador</dt>
											<dd>{request.mappingAssignee ?? 'Não atribuído'}</dd>
										</div>
									</dl>
								</td>
							</tr>
						{/if}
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
				Exibindo {firstVisibleItem}–{lastVisibleItem} de {totalItems} entradas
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
		/* Mesmo comportamento da versão anterior: abaixo desta largura a tabela
		   não se comprime mais — o .table-scroll rola na horizontal e esconde o
		   excedente. Deve cobrir a soma das colunas fixas (894px) + o mínimo de
		   TÍTULO/PROTOCOLO, senão as células se sobrepõem. */
		min-width: 1100px;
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
	}

	tbody tr:last-child td {
		border-bottom: none;
	}

	/* Linha clicável: hover e ponteiro indicam que abre a solicitação. */
	.data-row {
		cursor: pointer;
	}

	.data-row td {
		transition: background-color var(--motion-duration) var(--motion-easing);
	}

	.data-row:hover td,
	.data-row:focus-within td {
		background: var(--background-color);
	}

	.data-row.is-expanded td {
		border-bottom: none;
	}

	/* Coluna do chevron, sem rótulo visível: 8px + botão de 32px + 8px, mesma
	   distância até a borda do card e até a coluna DATA. */
	.expand-col {
		width: 48px;
		padding-inline: var(--spacing-sm);
		text-align: center;
	}

	/* A coluna do chevron já separa a data da borda: padding esquerdo menor. */
	.data-col {
		width: 120px;
		padding-left: var(--spacing-sm);
	}

	.solicitante-col {
		width: 200px;
	}

	.pdf-action-col {
		width: 56px;
		padding-inline: var(--spacing-sm);
		text-align: center;
	}

	/* STATUS: 130px do badge (max-width) + 48px de padding. */
	.status-col {
		width: 180px;
	}

	.responsavel-col {
		width: 170px;
	}

	/* Prioridade e Ações: conteúdo curto, então padding lateral menor. */
	.prioridade-col {
		width: 112px;
	}

	th.prioridade-col,
	td.prioridade-col {
		padding-inline: var(--spacing-md);
	}

	.expand-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		width: 32px;
		height: 32px;
		padding: 0;
		border: var(--border-default);
		border-radius: var(--radius-sm);
		background: var(--white);
		color: var(--text-color-primary);
		cursor: pointer;
	}

	.expand-btn:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.expand-btn :global(.material-symbols-outlined) {
		transition: transform var(--motion-duration) var(--motion-easing);
	}

	.expand-btn.expanded :global(.material-symbols-outlined) {
		transform: rotate(180deg);
	}

	.row-link {
		display: flex;
		flex-direction: column;
		gap: 2px;
		color: inherit;
		text-decoration: none;
	}

	.row-link:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 4px;
		border-radius: var(--radius-xs);
	}

	.protocolo-action {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 0;
		border: none;
		background: none;
		color: var(--secondary-color);
		font: inherit;
		line-height: 1.2;
		text-align: left;
		cursor: pointer;
	}

	.protocolo-action .protocolo {
		color: inherit;
	}

	.protocolo-action:hover {
		text-decoration: underline;
	}

	.protocolo-action:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
		border-radius: var(--radius-sm);
	}

	.processo {
		font-weight: 700;
		white-space: normal;
		line-height: 1.3;
	}

	.sla-monitoring {
		margin-top: var(--spacing-xs);
		font: var(--paragrafo);
		font-size: 12px;
		color: var(--text-color-secondary);
	}

	.sla-monitoring summary {
		cursor: pointer;
		font-weight: 600;
	}

	.sla-monitoring__state[data-state='ok'] {
		color: var(--status-success);
	}

	.sla-monitoring__state[data-state='overdue'] {
		color: var(--status-error);
	}

	.sla-monitoring__state[data-state='limit'] {
		color: var(--status-attention);
	}

	.sla-monitoring__state[data-state='unknown'],
	.sla-monitoring__state[data-state='unavailable'] {
		color: var(--status-neutral);
	}

	.sla-monitoring__stopped {
		color: var(--status-warning);
	}

	.sla-monitoring__facts {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: 2px var(--spacing-sm);
		margin: var(--spacing-xs) 0 0;
	}

	.sla-monitoring__facts dt {
		font-weight: 600;
	}

	.sla-monitoring__facts dd {
		margin: 0;
	}

	.sla-monitoring__reasons {
		margin-top: var(--spacing-xs);
	}

	.sla-monitoring__reasons p {
		margin: 0;
	}

	.sla-monitoring__reasons-title {
		font-weight: 600;
	}

	.sla-monitoring__reasons ul {
		margin: 2px 0 0;
		padding-left: 1.1rem;
	}

	.sla-monitoring--empty {
		color: var(--status-neutral);
	}

	.data-text {
		display: flex;
		flex-direction: column;
	}

	/* Linha secundária (protocolo, hora): mesmo padrão do papel no AppTopBar. */
	.protocolo,
	.data-time {
		font: var(--paragrafo);
		font-size: 13px;
		color: var(--text-color-secondary);
	}

	.solicitante {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);
		min-width: 0;
	}

	/* Copiado do UsersTable (Gerenciar Usuários) para manter o padrão. */
	.avatar {
		width: 38px;
		height: 38px;
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		border-radius: 50%;
		background-color: var(--tint);
		color: var(--primary-color);
		font: var(--label);
		overflow: hidden;
	}

	.avatar img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.details-row td {
		padding: var(--spacing-md) var(--spacing-lg);
	}

	.details {
		display: flex;
		flex-wrap: wrap;
		gap: var(--spacing-lg);
		margin: 0;
		padding: var(--spacing-md);
		border-radius: var(--radius-sm);
		background: var(--background-color);
	}

	.details-item {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
	}

	.details dt {
		color: var(--gray);
		font: var(--label);
		font-size: 12px;
		text-transform: uppercase;
	}

	.details dd {
		margin: 0;
		font-weight: 600;
	}

	@media (prefers-reduced-motion: reduce) {
		.data-row td,
		.expand-btn :global(.material-symbols-outlined) {
			transition: none;
		}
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

	.responsavel,
	.solicitante-name {
		font-weight: 600;
	}

	/* Nome longo: no máximo duas linhas com reticências; o nome completo fica no title. */
	.solicitante-name {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}

	.status {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 11px;
		font-weight: 600;
		white-space: normal;
		max-width: 130px;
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

	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		padding: 64px 24px;
		text-align: center;
	}

	.empty-illustration {
		width: 120px;
		height: auto;
		margin-bottom: var(--spacing-lg);
		opacity: 0.9;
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

	.actions-col {
		width: 64px;
		padding-inline: var(--spacing-sm);
		text-align: center;
	}

	.data-col {
		color: var(--gray);
		line-height: 1.4;
	}

	.pagination-controls {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);
	}
</style>
