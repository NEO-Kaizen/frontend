<script lang="ts">
	import { page } from '$app/state';
	import { goto, invalidateAll } from '$app/navigation';
	import Button from '$lib/components/Button.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import {
		findOpenBatch,
		requestFieldChange,
		buildCreatePendingItemsPayload,
		toPendingBatches
	} from '$lib/services/pendency.service';
	import type { ListPendenciesResponse, PendingFieldRef } from '$lib/types/pendency';
	import { toastState } from '$lib/states/toast.svelte';
	import { statusChangeTargets, statusThemeVars } from '$lib/utils/status';
	import type { InternalNotesResponse } from '$lib/types/internal-note';
	import type { InternalRequestDetail } from '$lib/types/request';
	import type { CriterionNotes, PrioritizationResult } from '$lib/types/prioritization';
	import { SvelteMap } from 'svelte/reactivity';
	import { buildFieldLookup } from '$lib/pendency/field-catalog';
	import { can, has } from '$lib/services/access.service';
	import { loadDraftFromSession } from '$lib/services/triage-draft.service';
	import { canAccessCurrentResponsible, canAccessResponsible } from '$lib/utils/permission-checks';
	import FieldPendencyModal from './pendency/FieldPendencyModal.svelte';
	import PendencyRequestModal from './pendency/PendencyRequestModal.svelte';
	import AssignAction from './AssignAction.svelte';
	import FloatingPrioritizationPanel from './prioritization/FloatingPrioritizationPanel.svelte';
	import QuickActions from './QuickActions.svelte';
	import SpecTabs from './SpecTabs.svelte';
	import StatusChangeModal from './status/StatusChangeModal.svelte';

	type StatusChangeUpdate = {
		protocol: string;
		status: InternalRequestDetail['status'];
		lastUpdate: string;
		lastTechnicalMessage?: string;
	};

	interface Props {
		solicitation: InternalRequestDetail;
		internalNotes: InternalNotesResponse | null;
		internalNotesError: string | null;
		internalNotesRetryable: boolean;
		pendencies: ListPendenciesResponse | null;
		pendenciesError: string | null;
		onSaveSuccess?: (updated: InternalRequestDetail) => void;
		onSaveError?: (message: string) => void;
		onTriageSuccess?: (updated: InternalRequestDetail) => void;
		onPrioritizationSuccess?: (updated: InternalRequestDetail) => void;
		onStatusChangeSuccess?: (update: StatusChangeUpdate) => void;
		onMappingSuccess?: () => void;
		/** Incrementado após mudança de Status, triagem ou mapeamento. */
		statusTimeRefreshKey?: number;
	}

	let {
		solicitation,
		internalNotes,
		internalNotesError,
		internalNotesRetryable,
		pendencies,
		pendenciesError,
		onSaveSuccess,
		onSaveError,
		onTriageSuccess,
		onPrioritizationSuccess,
		onStatusChangeSuccess,
		onMappingSuccess,
		statusTimeRefreshKey = 0
	}: Props = $props();

	const currentUser = $derived(page.data.user);

	async function handlePendencySaved(): Promise<void> {
		await invalidateAll();
	}

	// ---- Modo "Solicitar Alteração" (marcação por campo + envio em lote) ----

	type PendencyDraftEntry = {
		field: PendingFieldRef;
		comment: string;
	};

	let isPendencyMode = $state(false);
	let pendingDraft = new SvelteMap<string, PendencyDraftEntry>();
	let pendingFieldPath = $state<string | null>(null);
	let isPendencySaving = $state(false);
	let pendencyError = $state<string | null>(null);
	let showPendencyCancelConfirm = $state(false);
	// Lote v0.4: observação geral + pedido de anexo (do lote) + campos do draft.
	// Preenchidos no modal de solicitação; enviados em um único POST.
	let pendingObservation = $state('');
	let pendingRequestAttachment = $state(false);
	let showPendencyRequestModal = $state(false);

	const fieldLookup = $derived(buildFieldLookup(solicitation));
	const markedFieldKeys = $derived(new Set(pendingDraft.keys()));
	const pendencyCount = $derived(pendingDraft.size);
	const pendingFieldRef = $derived(
		pendingFieldPath ? (fieldLookup.get(pendingFieldPath) ?? null) : null
	);
	const pendingFieldEntry = $derived(
		pendingFieldPath ? (pendingDraft.get(pendingFieldPath) ?? null) : null
	);
	// Entradas do lote para o modal de confirmação (reaproveita o draft).
	const pendingEntries = $derived(
		[...pendingDraft.values()].map(({ field, comment }) => ({ field, comment }))
	);

	// Bloqueio de nova pendência (§4/§9): enquanto existir lote em aberto
	// (qualquer item sem decisão), o analista não pode criar outra pendência.
	// Recalculado a cada load — após criar/revisar, `invalidateAll` recarrega.
	const openBatch = $derived(findOpenBatch(toPendingBatches(pendencies)));
	const isPendencyBlocked = $derived(openBatch !== null);

	function enterPendencyMode(draft?: { observation: string; requestAttachment: boolean }): void {
		if (isPendencyMode || isPendencyBlocked) return;
		pendingDraft.clear();
		pendingFieldPath = null;
		pendencyError = null;
		// Rascunho compartilhado com o modal de criação pelo histórico
		// (SpecTabs → PendencyRequestModal): preserva observação + anexo
		// digitados antes de entrar na marcação por campo. Sem draft,
		// começa vazio (fluxo do Quick Action).
		pendingObservation = draft?.observation ?? '';
		pendingRequestAttachment = draft?.requestAttachment ?? false;
		showPendencyRequestModal = false;
		showPendencyCancelConfirm = false;
		isPendencyMode = true;
	}

	function exitPendencyMode(): void {
		isPendencyMode = false;
		pendingDraft.clear();
		pendingFieldPath = null;
		pendencyError = null;
		pendingObservation = '';
		pendingRequestAttachment = false;
		showPendencyRequestModal = false;
		showPendencyCancelConfirm = false;
	}

	function handleFieldPendencyClick(path: string): void {
		if (!fieldLookup.has(path)) return;
		pendingFieldPath = path;
		pendencyError = null;
	}

	function handlePendencyConfirm(value: { comment: string }): void {
		if (pendingFieldPath && pendingFieldRef) {
			pendingDraft.set(pendingFieldPath, {
				field: pendingFieldRef,
				comment: value.comment
			});
		}
		pendingFieldPath = null;
	}

	function handlePendencyRemove(path: string): void {
		if (!fieldLookup.has(path)) return;
		pendingDraft.delete(path);
		if (pendingFieldPath === path) {
			pendingFieldPath = null;
		}
	}

	function handlePendencyCancelRequest(): void {
		if (pendingDraft.size === 0 && !pendingObservation.trim() && !pendingRequestAttachment) {
			exitPendencyMode();
			return;
		}
		showPendencyCancelConfirm = true;
	}

	// Abre o modal do lote (observação + anexo + resumo dos campos). Permite
	// lote só com observação (sem campo marcado) — a validação final fica no
	// modal + service antes do POST único.
	function handlePendencySaveRequest(): void {
		if (isPendencySaving) return;
		pendencyError = null;
		showPendencyRequestModal = true;
	}

	function handlePendencyDraftChange(draft: {
		observation: string;
		requestAttachment: boolean;
	}): void {
		pendingObservation = draft.observation;
		pendingRequestAttachment = draft.requestAttachment;
	}

	// Confirmação do modal: um único POST com o lote inteiro (observação e/ou
	// campos + requestAttachment do lote). Após sucesso: fecha o modal, limpa
	// o draft, recarrega os dados e abre a aba de histórico — que passa a
	// representar o novo estado (lote agrupado por `batchId`).
	async function handlePendencyRequestConfirm(value: {
		observation: string;
		requestAttachment: boolean;
		items: { fieldKey: string; comment: string }[];
	}): Promise<void> {
		if (isPendencySaving) return;
		pendingObservation = value.observation;
		pendingRequestAttachment = value.requestAttachment;
		const payload = buildCreatePendingItemsPayload({
			observation: pendingObservation,
			requestAttachment: pendingRequestAttachment,
			items: value.items
		});
		isPendencySaving = true;
		pendencyError = null;
		const result = await requestFieldChange(solicitation.protocol, payload);
		isPendencySaving = false;
		if (result.ok) {
			showPendencyRequestModal = false;
			exitPendencyMode();
			toastState.add('Pendência solicitada com sucesso.', 'success');
			await invalidateAll();
			const url = new URL(page.url);
			url.searchParams.set('aba', 'historico');
			// Plugin não aceita query string após resolve() (eslint-plugin-svelte#1327).
			// eslint-disable-next-line svelte/no-navigation-without-resolve
			await goto(`${url.pathname}?${url.searchParams.toString()}`, {
				noScroll: true,
				keepFocus: true
			});
		} else {
			pendencyError = result.error.message;
		}
	}

	let statusTheme = $derived(statusThemeVars(solicitation.status, page.data.portalConfig.statuses));

	let displayScore = $derived(
		solicitation.prioritization.score === null ? '-' : String(solicitation.prioritization.score)
	);

	let priorityLabel = $derived(solicitation.prioritization.label ?? 'Prioridade a ser calculada');

	let isPriorityCalculated = $derived(solicitation.prioritization.score !== null);

	let maxScore = $derived(solicitation.prioritization.maxScore ?? 50);

	function priorityBadgeTheme(
		label: string | null,
		hasScore: boolean
	): { bg: string; color: string; border: string } {
		if (!hasScore || !label) {
			return {
				bg: 'var(--status-neutral-bg)',
				color: 'var(--status-neutral)',
				border: 'var(--status-neutral)'
			};
		}

		switch (label) {
			case 'Crítica':
				return {
					bg: 'var(--status-red-bg)',
					color: 'var(--status-red)',
					border: 'var(--status-red)'
				};

			case 'Alta':
				return {
					bg: 'var(--status-yellow-bg)',
					color: 'var(--status-yellow)',
					border: 'var(--status-yellow)'
				};

			case 'Média':
				return {
					bg: 'var(--status-blue-bg)',
					color: 'var(--status-blue)',
					border: 'var(--status-blue)'
				};

			default:
				return {
					bg: 'var(--status-neutral-bg)',
					color: 'var(--status-neutral)',
					border: 'var(--status-neutral)'
				};
		}
	}

	let badgeTheme = $derived(
		priorityBadgeTheme(solicitation.prioritization.label, isPriorityCalculated)
	);

	const assigneeId = $derived(solicitation.assignee?.id ?? null);
	const mappingAssigneeId = $derived(solicitation.mappingAssignee?.id ?? null);

	const canAssignBase = $derived(
		canAccessCurrentResponsible('request:assign', currentUser, assigneeId, mappingAssigneeId)
	);
	const canReadAssigneeDirectory = $derived(has('assignee_directory:read', currentUser));
	const canAssign = $derived(canAssignBase && canReadAssigneeDirectory);
	const assignUnavailableReason = $derived(
		canAssignBase && !canReadAssigneeDirectory
			? 'Seu perfil pode atribuir, mas não possui acesso ao diretório de responsáveis.'
			: null
	);
	const assignDisabledHints = $derived<Readonly<Record<string, string>>>(
		assignUnavailableReason ? { assignResponsible: assignUnavailableReason } : {}
	);

	const canCalculate = $derived(
		can('prioritization:write', 'all', currentUser) ||
			(can('prioritization:write', 'assigned', currentUser) &&
				Boolean(currentUser && solicitation.assignee?.id === currentUser.id))
	);

	// "Alterar Status" (`PATCH /requests/:protocol/status` §3.3):
	// `request:status_override` (global) libera alvos restritos/fora do modo;
	// `request:status_change` continua decidindo a custódia da solicitação.
	// Os alvos vêm do PortalConfig.
	const portalStatuses = $derived(page.data.portalConfig.statuses ?? []);
	const currentStatusId = $derived(
		portalStatuses.find((status) => status.name === solicitation.status)?.id ?? null
	);
	const canOverrideStatus = $derived(has('request:status_override', currentUser));
	const statusChangeMode = $derived.by<'all' | 'assigned' | null>(() => {
		if (can('request:status_change', 'all', currentUser)) return 'all';
		if (
			canAccessCurrentResponsible(
				'request:status_change',
				currentUser,
				assigneeId,
				mappingAssigneeId
			)
		) {
			return 'assigned';
		}
		return null;
	});
	const statusChangeOptions = $derived(
		statusChangeMode ? statusChangeTargets(portalStatuses, currentStatusId, canOverrideStatus) : []
	);
	const canChangeStatus = $derived(statusChangeOptions.length > 0);

	const hiddenQuickActionKeys = $derived.by(() => {
		const hidden: string[] = [];

		if (!canAssignBase) {
			hidden.push('assignResponsible');
		}

		if (!canCalculate) {
			hidden.push('priorityCalculator');
		}

		if (!canChangeStatus) {
			hidden.push('changeStatus');
		}

		// Pendências continuam exclusivas da triagem; o designado do
		// mapeamento não deve abrir um modal que o backend vai recusar.
		if (!canAccessResponsible('pending_item:read', currentUser, assigneeId)) {
			hidden.push('informPending');
		}

		return hidden;
	});

	const existingPriorityResult = $derived<PrioritizationResult | null>(
		isPriorityCalculated && solicitation.prioritization.label
			? {
					score: solicitation.prioritization.score as number,
					maxScore,
					level: solicitation.prioritization.label as PrioritizationResult['level']
				}
			: null
	);

	// ---- Calculadora flutuante (R1-R9) ----
	let isCalculatorOpen = $state(false);
	let isCalculatorMinimized = $state(false);
	let calculatorPos = $state<{ x: number; y: number } | null>(null);
	function seededPreliminaryComplexity(protocol: string): string {
		// Rascunho de sessão (edição não salva) tem precedência sobre o detalhe
		// interno — mesma precedência de applyDraftPrecedence na TriageSection.
		return (
			loadDraftFromSession(protocol)?.preliminaryComplexity ??
			solicitation.triage?.preliminaryComplexity ??
			''
		);
	}

	// svelte-ignore state_referenced_locally
	let triagePreliminaryComplexity = $state(seededPreliminaryComplexity(solicitation.protocol));
	let lastSeededComplexityProtocol = '';

	// Ao trocar de protocolo, não vaza o texto da Triagem anterior: semeia com o
	// rascunho atual (sessão ou detalhe salvo), cobrindo a Calculadora aberta via
	// QuickAction antes de a Triagem montar — ao montar, a TriageSection emite o
	// rascunho carregado e esse valor prevalece daí em diante.
	$effect(() => {
		const protocol = solicitation.protocol;
		if (protocol === lastSeededComplexityProtocol) return;
		lastSeededComplexityProtocol = protocol;
		triagePreliminaryComplexity = seededPreliminaryComplexity(protocol);
	});

	function handlePreliminaryComplexityChange(preliminaryComplexity: string): void {
		triagePreliminaryComplexity = preliminaryComplexity;
	}

	let isAssignModalOpen = $state(false);
	let statusModalProtocol = $state<string | null>(null);

	function handleOpenCalculator() {
		if (!canCalculate) {
			return;
		}

		isCalculatorOpen = true;
		isCalculatorMinimized = false;
	}

	function handleCloseCalculator() {
		isCalculatorOpen = false;

		// R5: não reseta o que foi preenchido — estado interno da calculadora permanece.
	}

	function handleToggleMinimize() {
		isCalculatorMinimized = !isCalculatorMinimized;
	}

	function handleCalculatorPositionChange(pos: { x: number; y: number }) {
		calculatorPos = pos;
	}

	function handleCalculatorSave(result: PrioritizationResult, notes: CriterionNotes) {
		solicitation = {
			...solicitation,
			prioritization: {
				score: result.score,
				maxScore: 50 as const,
				label: result.level,
				notes: { ...notes }
			}
		};

		// Priorização possui contrato próprio de sucesso.
		// Não dispara efeitos exclusivos da Triagem.
		onPrioritizationSuccess?.(solicitation);
		onSaveSuccess?.(solicitation);
	}

	function handleAssignSuccess(updated: InternalRequestDetail): void {
		solicitation = updated;
	}

	async function handleStatusChangeSaved(update: StatusChangeUpdate): Promise<void> {
		if (update.protocol !== solicitation.protocol) return;
		// A resposta do PATCH não traz o detalhe completo — recarrega o load.
		onStatusChangeSuccess?.(update);
		await invalidateAll();
	}

	function handleQuickAction(key: string) {
		if (key === 'priorityCalculator') {
			if (!canCalculate) {
				return;
			}

			handleOpenCalculator();
		} else if (key === 'assignResponsible') {
			if (!canAssign) {
				return;
			}

			isAssignModalOpen = true;
		} else if (key === 'changeStatus') {
			if (!canChangeStatus) {
				return;
			}

			statusModalProtocol = solicitation.protocol;
		}
	}
</script>

{#snippet headerSnippet()}
	<div class="header-row" id="internal-request-summary">
		<div class="header-left">
			<div class="header-meta">
				<span
					class="status-badge"
					style:background-color={statusTheme.bg}
					style:color={statusTheme.color}
					style:border={`1px solid ${statusTheme.border}`}
				>
					{solicitation.status.toUpperCase()}
				</span>
				<span class="protocol">{solicitation.protocol}</span>
			</div>
			<h1 class="solicitation-title">{solicitation.demand.title}</h1>
			<div class="responsible-field" aria-label="Responsável da solicitação">
				<span class="responsible-label">
					<Icon iconName="person" iconSize="sm" />
					Responsável
				</span>
				<span
					class="responsible-value"
					class:is-unassigned={!solicitation.assignee?.name && !solicitation.mappingAssignee?.name}
					title={solicitation.assignee?.name ?? 'Não atribuído'}
				>
					{solicitation.assignee?.name ?? solicitation.mappingAssignee?.name ?? 'Não atribuído'}
				</span>
			</div>
		</div>
		{@render prioritizationCardSnippet()}
	</div>
{/snippet}

{#snippet prioritizationCardSnippet()}
	<div
		class="prio-card"
		role="status"
		aria-label={isPriorityCalculated
			? `Prioridade ${priorityLabel} com pontuação ${displayScore} de ${maxScore}`
			: 'Prioridade a ser calculada'}
	>
		<span class="prio-label">
			<Icon iconName="security" iconSize="sm" />
			Priorização
		</span>
		<div class="prio-score-row">
			<span class="prio-score" class:muted={!isPriorityCalculated}>
				{displayScore}<span class="prio-max">/{maxScore}</span>
			</span>
			<span
				class="prio-badge"
				style:background-color={badgeTheme.bg}
				style:color={badgeTheme.color}
				style:border={`1px solid ${badgeTheme.border}`}
			>
				{priorityLabel}
			</span>
		</div>
	</div>
{/snippet}

<div class="solicitation-specs-page">
	{@render headerSnippet()}

	{#if pendencyError}
		<p class="pendency-feedback pendency-error" role="alert">{pendencyError}</p>
	{/if}

	{#if isPendencyBlocked && !isPendencyMode}
		<p class="pendency-feedback pendency-blocked" role="status">
			Há uma pendência em aberto aguardando resposta ou revisão. Conclua todas as decisões na aba de
			histórico para solicitar uma nova pendência.
		</p>
	{/if}

	<SpecTabs
		{solicitation}
		{internalNotes}
		{internalNotesError}
		{internalNotesRetryable}
		{pendencies}
		{pendenciesError}
		{onSaveSuccess}
		{onSaveError}
		{onTriageSuccess}
		onOpenCalculator={handleOpenCalculator}
		onPreliminaryComplexityChange={handlePreliminaryComplexityChange}
		{isPendencyMode}
		{pendencyCount}
		{isPendencySaving}
		{markedFieldKeys}
		onFieldPendencyClick={handleFieldPendencyClick}
		onFieldPendencyRemove={handlePendencyRemove}
		onPendencySave={handlePendencySaveRequest}
		onPendencyCancel={handlePendencyCancelRequest}
		onRequestFieldChange={enterPendencyMode}
		{onMappingSuccess}
		{statusTimeRefreshKey}
	/>

	<QuickActions
		{solicitation}
		{currentUser}
		onSaved={handlePendencySaved}
		onRequestChange={enterPendencyMode}
		isRequestChangeBlocked={isPendencyBlocked}
		hiddenActionKeys={hiddenQuickActionKeys}
		disabledActionHints={assignDisabledHints}
		hasExistingPriority={isPriorityCalculated}
		existingPriorityDisplay={isPriorityCalculated
			? `${displayScore}/${maxScore} — ${priorityLabel}`
			: null}
		onAction={handleQuickAction}
	/>

	<FloatingPrioritizationPanel
		protocol={solicitation.protocol}
		preliminaryComplexity={triagePreliminaryComplexity}
		initialNotes={solicitation.prioritization.notes}
		existingResult={existingPriorityResult}
		isOpen={isCalculatorOpen && canCalculate}
		isMinimized={isCalculatorMinimized}
		position={calculatorPos}
		hasExistingPriority={isPriorityCalculated}
		existingPriorityDisplay={isPriorityCalculated
			? `${displayScore}/${maxScore} — ${priorityLabel}`
			: null}
		onClose={handleCloseCalculator}
		onMinimize={handleToggleMinimize}
		onPositionChange={handleCalculatorPositionChange}
		onSave={handleCalculatorSave}
	/>

	{#if isAssignModalOpen && canAssign}
		<AssignAction
			protocol={solicitation.protocol}
			currentAssigneeId={solicitation.assignee?.id ?? solicitation.mappingAssignee?.id ?? null}
			currentAssigneeName={solicitation.assignee?.name ?? null}
			currentMappingAssigneeId={solicitation.mappingAssignee?.id ?? null}
			currentMappingAssigneeName={solicitation.mappingAssignee?.name ?? null}
			currentAssigneeDeadline={solicitation.assigneeDeadline ?? null}
			onclose={() => (isAssignModalOpen = false)}
			onSuccess={handleAssignSuccess}
		/>
	{/if}

	{#if statusModalProtocol === solicitation.protocol && canChangeStatus}
		<StatusChangeModal
			protocol={solicitation.protocol}
			currentStatusName={solicitation.status}
			statuses={portalStatuses}
			targets={statusChangeOptions}
			onSaved={handleStatusChangeSaved}
			onclose={() => (statusModalProtocol = null)}
		/>
	{/if}
</div>

{#if pendingFieldPath && pendingFieldRef}
	<FieldPendencyModal
		field={pendingFieldRef}
		existing={pendingFieldEntry ? { comment: pendingFieldEntry.comment } : null}
		onConfirm={handlePendencyConfirm}
		onRemove={() => {
			if (pendingFieldPath) handlePendencyRemove(pendingFieldPath);
		}}
		onclose={() => (pendingFieldPath = null)}
	/>
{/if}

{#if showPendencyRequestModal}
	<PendencyRequestModal
		entries={pendingEntries}
		initialObservation={pendingObservation}
		initialRequestAttachment={pendingRequestAttachment}
		isSaving={isPendencySaving}
		serverError={pendencyError}
		onConfirm={handlePendencyRequestConfirm}
		onRemoveItem={handlePendencyRemove}
		onDraftChange={handlePendencyDraftChange}
		onclose={() => (showPendencyRequestModal = false)}
	/>
{/if}

{#if showPendencyCancelConfirm}
	<Modal
		title="Cancelar solicitação de alteração?"
		onclose={() => (showPendencyCancelConfirm = false)}
	>
		<div class="pendency-cancel-body">
			<p>Há uma solicitação de pendência não enviada. Deseja descartá-la e cancelar?</p>
			<div class="pendency-cancel-actions">
				<Button variant="outline-neutral" onclick={() => (showPendencyCancelConfirm = false)}>
					Continuar marcando
				</Button>
				<Button variant="primary" onclick={exitPendencyMode}>Descartar e cancelar</Button>
			</div>
		</div>
	</Modal>
{/if}

<style>
	.solicitation-specs-page {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
		width: 100%;
	}

	.header-row {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: var(--spacing-lg);
	}

	.header-left {
		display: flex;
		flex-direction: column;
		gap: 5px;
		flex: 1;
		min-width: 0;
	}

	.header-meta {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}

	.status-badge {
		display: inline-block;
		padding: 3px 10px;
		border-radius: var(--radius-md);
		font-family: var(--font-inter);
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.03em;
		white-space: nowrap;
	}

	.protocol {
		font-family: var(--font-inter);
		font-size: 13px;
		font-weight: 500;
		color: var(--gray);
	}

	.solicitation-title {
		margin: 0;
		font-family: var(--font-montserrat);
		font-size: 22px;
		font-weight: 700;
		color: var(--primary-color);
		line-height: 1.3;
		word-break: break-word;
		overflow-wrap: anywhere;
	}

	.pendency-feedback {
		margin: 0;
		padding: 10px 14px;
		border-radius: var(--radius-sm);
		font-family: var(--font-inter);
		font-size: 13px;
		font-weight: 600;
	}

	.pendency-error {
		background-color: var(--status-red-bg);
		color: var(--status-red);
		border: 1px solid var(--status-red);
	}

	.pendency-blocked {
		background-color: var(--status-yellow-bg);
		color: var(--status-yellow);
		border: 1px solid var(--status-yellow);
	}

	.pendency-cancel-body {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
	}

	.pendency-cancel-body p {
		margin: 0;
		font-family: var(--font-inter);
		font-size: 14px;
		color: var(--black);
		line-height: 1.5;
	}

	.pendency-cancel-actions {
		display: flex;
		justify-content: flex-end;
		gap: var(--spacing-sm);
		flex-wrap: wrap;
	}

	.responsible-field {
		display: flex;
		flex-direction: row;
		align-items: center;
		justify-content: center;
		gap: 4px;
		padding: 5px 10px;
		background: linear-gradient(135deg, var(--white) 0%, var(--background-color) 100%);
		border: 1px solid var(--white-gray);
		border-left: 3px solid var(--secondary-color);
		border-radius: var(--radius-sm);
		box-shadow: var(--regular-shadow);
		width: fit-content;
		min-width: 180px;
		max-width: 100%;
		text-align: center;
		flex-shrink: 0;
	}

	.responsible-field :global(.material-symbols-outlined) {
		color: var(--gray);
	}

	.responsible-label {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		font-family: var(--font-inter);
		font-size: 11px;
		font-weight: 600;
		color: var(--gray);
		letter-spacing: 0.02em;
		white-space: nowrap;
	}

	.responsible-value {
		font-family: var(--font-inter);
		font-size: 13px;
		font-weight: 700;
		color: var(--primary-color);
		line-height: 1.3;
		word-break: break-word;
		overflow-wrap: anywhere;
		max-width: 220px;
		text-align: center;
	}

	.responsible-value.is-unassigned {
		color: var(--gray);
		font-weight: 400;
		font-style: italic;
	}

	.prio-card {
		background: linear-gradient(135deg, var(--white) 0%, var(--background-color) 100%);
		border: 1px solid var(--white-gray);
		border-left: 3px solid var(--secondary-color);
		border-radius: var(--radius-sm);
		padding: 14px 18px;
		display: flex;
		flex-direction: column;
		gap: 8px;
		box-shadow: var(--regular-shadow);
		min-width: 220px;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		text-align: center;
	}

	.prio-label {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		font-family: var(--font-inter);
		font-size: 11px;
		font-weight: 600;
		color: var(--gray);
		letter-spacing: 0.02em;
	}

	.prio-score-row {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 10px;
	}

	.prio-score {
		font-family: var(--font-montserrat);
		font-size: 26px;
		font-weight: 800;
		color: var(--status-blue);
		line-height: 1;
	}

	.prio-score.muted {
		color: var(--gray);
	}

	.prio-max {
		font-size: 14px;
		font-weight: 600;
		color: var(--gray);
		margin-left: 1px;
	}

	.prio-badge {
		padding: 3px 8px;
		border-radius: var(--radius-md);
		font-family: var(--font-inter);
		font-size: 11px;
		font-weight: 700;
		white-space: nowrap;
	}

	@media (max-width: 768px) {
		.header-row {
			flex-direction: column;
		}

		.prio-card {
			width: 100%;
		}

		.responsible-field {
			width: 100%;
			min-width: 0;
		}
	}

	@media (max-width: 640px) {
		.solicitation-title {
			font-size: 18px;
		}
	}
</style>
