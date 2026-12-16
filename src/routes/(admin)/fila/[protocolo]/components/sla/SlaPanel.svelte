<script lang="ts">
	import { page } from '$app/state';
	import Button from '$lib/components/Button.svelte';
	import { toastState } from '$lib/states/toast.svelte';
	import { getSlaState, pauseSla, resumeSla } from '$lib/services/sla.service';
	import type { SlaServiceError } from '$lib/services/sla.service';
	import {
		SLA_PAUSE_REASON_LABELS,
		type PauseSlaPayload,
		type ResumeSlaPayload,
		type SlaCurrentPause,
		type SlaPauseActor,
		type SlaPauseStateResponse,
		type SlaPauseStatusSnapshot
	} from '$lib/types/sla';
	import { formatDateTime } from '$lib/utils/dates';
	import { formatDuration } from '$lib/utils/durations';
	import { canAccessCurrentResponsible } from '$lib/utils/permission-checks';
	import SlaPauseModal from './SlaPauseModal.svelte';
	import SlaResumeModal from './SlaResumeModal.svelte';

	interface Props {
		protocol: string;
		assigneeId: string | null;
		mappingAssigneeId: string | null;
		isTerminal: boolean;
		refreshKey?: number;
	}

	let { protocol, assigneeId, mappingAssigneeId, isTerminal, refreshKey = 0 }: Props = $props();

	const currentUser = $derived(page.data.user);

	let slaState = $state<SlaPauseStateResponse | null>(null);
	let isLoading = $state(true);
	let loadError = $state<SlaServiceError | null>(null);
	let isSubmitting = $state(false);
	let submitError = $state<string | null>(null);
	let showPauseModal = $state(false);
	let showResumeModal = $state(false);
	let locallyClosed = $state(false);

	// Descarta respostas de carregamentos anteriores sem bloquear a nova consulta.
	let generation = 0;
	let loadedSignature: string | null = null;

	const canManageSla = $derived(
		canAccessCurrentResponsible('request:sla_pause', currentUser, assigneeId, mappingAssigneeId)
	);
	const isHidden = $derived(loadError?.status === 403 || loadError?.status === 404);
	const isPaused = $derived(slaState?.isPaused === true);
	const currentPause = $derived(slaState?.currentPause ?? null);
	const showActions = $derived(Boolean(slaState) && canManageSla && !isTerminal && !locallyClosed);
	const history = $derived(
		[...(slaState?.history ?? [])].sort((a, b) => b.endedAt.localeCompare(a.endedAt))
	);

	async function loadSla(): Promise<void> {
		const current = ++generation;
		isLoading = true;
		loadError = null;

		const result = await getSlaState(protocol);
		if (current !== generation) return;

		if (result.ok) {
			slaState = result.data;
		} else {
			slaState = null;
			loadError = result.error;
		}
		isLoading = false;
	}

	$effect(() => {
		const signature = `${protocol}:${refreshKey}`;
		if (loadedSignature === signature) return;
		loadedSignature = signature;
		void loadSla();
	});

	function handlePausePayload(payload: PauseSlaPayload): void {
		void submitPause(payload);
	}

	async function submitPause(payload: PauseSlaPayload): Promise<void> {
		if (isSubmitting) return;
		submitError = null;
		isSubmitting = true;

		const result = await pauseSla(protocol, payload);
		isSubmitting = false;

		if (result.ok) {
			slaState = result.data;
			showPauseModal = false;
			toastState.add('SLA pausado com sucesso.', 'success');
			return;
		}

		await handleMutationError(result.error, () => (showPauseModal = false));
	}

	function handleResumePayload(payload: ResumeSlaPayload): void {
		void submitResume(payload);
	}

	async function submitResume(payload: ResumeSlaPayload): Promise<void> {
		if (isSubmitting) return;
		submitError = null;
		isSubmitting = true;

		const result = await resumeSla(protocol, payload);
		isSubmitting = false;

		if (result.ok) {
			slaState = result.data;
			showResumeModal = false;
			toastState.add('SLA retomado com sucesso.', 'success');
			return;
		}

		await handleMutationError(result.error, () => (showResumeModal = false));
	}

	async function handleMutationError(
		error: SlaServiceError,
		closeModal: () => void
	): Promise<void> {
		const shouldSync =
			error.status === 403 ||
			error.status === 404 ||
			error.code === 'sla_already_paused' ||
			error.code === 'sla_not_paused' ||
			error.code === 'sla_request_closed' ||
			error.code === 'request_not_found';

		if (!shouldSync) {
			submitError = error.message;
			return;
		}

		submitError = null;
		closeModal();

		if (error.code === 'sla_request_closed') {
			locallyClosed = true;
		}

		await loadSla();
		toastState.add(error.message, 'error');
	}

	function openPause(): void {
		submitError = null;
		showPauseModal = true;
	}

	function openResume(): void {
		submitError = null;
		showResumeModal = true;
	}

	function closePause(): void {
		if (isSubmitting) return;
		showPauseModal = false;
		submitError = null;
	}

	function closeResume(): void {
		if (isSubmitting) return;
		showResumeModal = false;
		submitError = null;
	}

	function pauseReasonLabel(pause: SlaCurrentPause): string {
		return SLA_PAUSE_REASON_LABELS[pause.reason];
	}

	function actorLabel(actor: SlaPauseActor | null): string {
		const name = actor?.displayName?.trim();
		return name ? name : 'Sistema';
	}

	function statusSnapshotLabel(snapshot: SlaPauseStatusSnapshot | null): string {
		if (!snapshot) return 'Status não informado';
		if (snapshot.statusId === null) return `${snapshot.name} (Status removido)`;
		return snapshot.name;
	}

	function hasText(value: string | null): value is string {
		return typeof value === 'string' && value.trim().length > 0;
	}

	function pauseCountLabel(count: number): string {
		return count === 1 ? '1 pausa encerrada' : `${count} pausas encerradas`;
	}
</script>

{#if !isHidden}
	<section class="sla-panel" aria-labelledby="sla-panel-title" aria-busy={isLoading && !slaState}>
		<header class="section-header">
			<div>
				<h3 id="sla-panel-title" class="section-title">Prazo de SLA</h3>
				<p class="section-subtitle">
					Pausas registradas para dependências que suspendem o prazo do SLA.
				</p>
			</div>

			{#if slaState}
				<span class="status-badge" class:is-paused={isPaused}>
					{isPaused ? 'Pausado' : 'Em andamento'}
				</span>
			{/if}
		</header>

		{#if isLoading && !slaState}
			<div class="state" role="status" aria-live="polite" aria-busy="true">
				<span class="spinner" aria-hidden="true"></span>
				<p>Carregando SLA…</p>
			</div>
		{:else if loadError}
			<div class="state state-error" role="alert">
				<p>{loadError.message}</p>
				<Button variant="outline-neutral" onclick={() => void loadSla()}>Tentar novamente</Button>
			</div>
		{:else if slaState}
			<div class="sla-content">
				<div class="overview">
					<div class="metric">
						<span class="metric-label">Tempo pausado (corrido)</span>
						<strong class="metric-value">
							{formatDuration(slaState.totalPausedMinutes * 60_000)}
						</strong>
						<span class="metric-detail">{pauseCountLabel(history.length)}</span>
					</div>

					<div class="overview-meta">
						<span>Calculado em {formatDateTime(slaState.calculatedAt)}</span>
						{#if isLoading}
							<span class="refreshing" role="status">Atualizando…</span>
						{/if}
					</div>
				</div>

				{#if currentPause}
					<div class="current-pause">
						<div class="current-header">
							<h4>Pausa em andamento</h4>
							<span>Desde {formatDateTime(currentPause.startedAt)}</span>
						</div>

						<dl class="details">
							<div>
								<dt>Motivo</dt>
								<dd>{pauseReasonLabel(currentPause)}</dd>
							</div>
							<div>
								<dt>Aberta por</dt>
								<dd>{actorLabel(currentPause.createdBy)}</dd>
							</div>
							<div>
								<dt>Status na pausa</dt>
								<dd>{statusSnapshotLabel(currentPause.statusAtPause)}</dd>
							</div>
							{#if hasText(currentPause.supplierName)}
								<div>
									<dt>Fornecedor ou terceiro</dt>
									<dd>{currentPause.supplierName}</dd>
								</div>
							{/if}
							{#if hasText(currentPause.externalProtocol)}
								<div>
									<dt>Protocolo externo</dt>
									<dd>{currentPause.externalProtocol}</dd>
								</div>
							{/if}
							<div class="detail-wide">
								<dt>Justificativa</dt>
								<dd>{currentPause.justification}</dd>
							</div>
							<div class="detail-wide">
								<dt>Dependência</dt>
								<dd>{currentPause.dependencyDescription}</dd>
							</div>
						</dl>
					</div>
				{:else}
					<p class="no-current-pause" role="status">Nenhuma pausa em andamento.</p>
				{/if}

				<div class="history-section">
					<h4>Histórico de pausas</h4>

					{#if history.length === 0}
						<p class="empty-history" role="status">
							Ainda não há pausas encerradas para esta solicitação.
						</p>
					{:else}
						<ol class="history-list">
							{#each history as entry (entry.pauseId)}
								<li class="history-item">
									<div class="history-header">
										<div>
											<strong>{pauseReasonLabel(entry)}</strong>
											<span class="history-duration">
												{formatDuration(entry.durationMinutes * 60_000)}
											</span>
										</div>
										<span class="history-period">
											{formatDateTime(entry.startedAt)} — {formatDateTime(entry.endedAt)}
										</span>
									</div>

									<dl class="details">
										<div>
											<dt>Aberta por</dt>
											<dd>{actorLabel(entry.createdBy)}</dd>
										</div>
										<div>
											<dt>Encerrada por</dt>
											<dd>{actorLabel(entry.endedBy)}</dd>
										</div>
										<div>
											<dt>Status na pausa</dt>
											<dd>{statusSnapshotLabel(entry.statusAtPause)}</dd>
										</div>
										{#if hasText(entry.supplierName)}
											<div>
												<dt>Fornecedor ou terceiro</dt>
												<dd>{entry.supplierName}</dd>
											</div>
										{/if}
										{#if hasText(entry.externalProtocol)}
											<div>
												<dt>Protocolo externo</dt>
												<dd>{entry.externalProtocol}</dd>
											</div>
										{/if}
										<div class="detail-wide">
											<dt>Justificativa</dt>
											<dd>{entry.justification}</dd>
										</div>
										<div class="detail-wide">
											<dt>Dependência</dt>
											<dd>{entry.dependencyDescription}</dd>
										</div>
										{#if hasText(entry.resumeNote)}
											<div class="detail-wide">
												<dt>Nota de retomada</dt>
												<dd>{entry.resumeNote}</dd>
											</div>
										{/if}
									</dl>
								</li>
							{/each}
						</ol>
					{/if}
				</div>
			</div>

			{#if isTerminal && !locallyClosed}
				<p class="terminal-note" role="status">
					Solicitação encerrada. O SLA não pode ser pausado ou retomado.
				</p>
			{/if}

			{#if showActions}
				<div class="actions">
					{#if isPaused}
						<Button variant="primary" onclick={openResume}>Retomar SLA</Button>
					{:else}
						<Button variant="primary" onclick={openPause}>Pausar SLA</Button>
					{/if}
				</div>
			{/if}
		{/if}
	</section>
{/if}

{#if showPauseModal}
	<SlaPauseModal
		busy={isSubmitting}
		serverError={submitError}
		onclose={closePause}
		onSubmit={handlePausePayload}
	/>
{/if}

{#if showResumeModal}
	<SlaResumeModal
		busy={isSubmitting}
		serverError={submitError}
		onclose={closeResume}
		onSubmit={handleResumePayload}
	/>
{/if}

<style>
	.sla-panel {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
		min-width: 0;
		padding: var(--spacing-md);
		border: var(--border-default);
		border-radius: var(--radius-sm);
		background: var(--white);
	}

	.section-header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--spacing-md);
	}

	.section-title {
		margin: 0;
		font-family: var(--font-inter);
		font-size: 16px;
		font-weight: 700;
		color: var(--black);
	}

	.section-subtitle {
		margin: 4px 0 0;
		font-family: var(--font-inter);
		font-size: 13px;
		color: var(--secondary-color);
	}

	.status-badge {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 4px 10px;
		border-radius: 999px;
		background: var(--status-green-bg);
		border: 1px solid var(--status-green);
		color: var(--status-green);
		font-family: var(--font-inter);
		font-size: 12px;
		font-weight: 700;
		white-space: nowrap;
	}

	.status-badge.is-paused {
		background: var(--status-yellow-bg);
		border-color: var(--status-yellow);
		color: var(--status-yellow);
	}

	.sla-content {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
	}

	.overview {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--spacing-md);
		flex-wrap: wrap;
		padding: var(--spacing-sm) var(--spacing-md);
		border-radius: var(--radius-sm);
		background: var(--background-color, #f9fafb);
	}

	.metric {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.metric-label,
	.metric-detail,
	.overview-meta,
	.history-period,
	.current-header span {
		font-family: var(--font-inter);
		font-size: 12px;
		color: var(--secondary-color);
	}

	.metric-value {
		font-family: var(--font-inter);
		font-size: 24px;
		line-height: 1.2;
		color: var(--black);
	}

	.overview-meta {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 4px;
		text-align: right;
	}

	.refreshing {
		color: var(--gray);
	}

	.current-pause {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		padding: var(--spacing-md);
		border: 1px solid var(--status-yellow);
		border-radius: var(--radius-sm);
		background: var(--status-yellow-bg);
	}

	.current-header {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--spacing-sm);
		flex-wrap: wrap;
	}

	.current-header h4,
	.history-section h4 {
		margin: 0;
		font-family: var(--font-inter);
		font-size: 14px;
		font-weight: 700;
		color: var(--black);
	}

	.details {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--spacing-sm) var(--spacing-md);
		margin: 0;
	}

	.details div {
		min-width: 0;
	}

	.details dt {
		margin: 0 0 2px;
		font-family: var(--font-inter);
		font-size: 11px;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--secondary-color);
	}

	.details dd {
		margin: 0;
		font-family: var(--font-inter);
		font-size: 13px;
		line-height: 1.45;
		color: var(--text-color-primary);
		overflow-wrap: anywhere;
	}

	.detail-wide {
		grid-column: 1 / -1;
	}

	.no-current-pause,
	.empty-history,
	.terminal-note {
		margin: 0;
		font-family: var(--font-inter);
		font-size: 13px;
		color: var(--secondary-color);
	}

	.terminal-note {
		padding: 8px 12px;
		border-radius: var(--radius-sm);
		background: var(--background-color, #f9fafb);
	}

	.history-section {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
	}

	.history-list {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.history-item {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		padding: var(--spacing-sm) var(--spacing-md);
		border: var(--border-default);
		border-radius: var(--radius-sm);
	}

	.history-header {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--spacing-sm);
		flex-wrap: wrap;
		font-family: var(--font-inter);
		font-size: 13px;
		color: var(--text-color-primary);
	}

	.history-duration {
		margin-left: var(--spacing-sm);
		color: var(--secondary-color);
	}

	.actions {
		display: flex;
		justify-content: flex-end;
	}

	.state {
		display: flex;
		align-items: center;
		justify-content: center;
		flex-direction: column;
		gap: var(--spacing-sm);
		padding: var(--spacing-xl) var(--spacing-md);
		border: var(--border-default);
		border-radius: var(--radius-sm);
		text-align: center;
	}

	.state p {
		margin: 0;
		font-family: var(--font-inter);
		font-size: 14px;
		color: var(--secondary-color);
	}

	.state-error {
		border-color: var(--status-red);
		background: var(--status-red-bg);
	}

	.state-error p {
		color: var(--status-red);
	}

	.spinner {
		width: 24px;
		height: 24px;
		border: 3px solid var(--white-gray);
		border-top-color: var(--primary-color);
		border-radius: 50%;
		animation: spin 800ms linear infinite;
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.spinner {
			animation: none;
		}
	}

	@media (max-width: 760px) {
		.details {
			grid-template-columns: 1fr;
		}

		.overview {
			align-items: flex-start;
		}

		.overview-meta {
			align-items: flex-start;
			text-align: left;
		}
	}
</style>
