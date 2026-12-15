<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { onDestroy } from 'svelte';
	import { SvelteURLSearchParams } from 'svelte/reactivity';

	import Button from '$lib/components/Button.svelte';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import FilterSelect from '$lib/components/FilterSelect.svelte';
	import Pagination from '$lib/components/tables/Pagination.svelte';
	import SlaVersionDetailModal from './SlaVersionDetailModal.svelte';
	import {
		activateSlaPolicyVersion,
		loadSlaPolicyVersionDetail
	} from '$lib/config/sla-policy.service';
	import type {
		SlaPolicyHistoryQuery,
		SlaPolicyLoadError,
		SlaPolicyVersionSummary,
		SlaPolicyView
	} from '$lib/types/sla-policy';
	import { SLA_CONSUMPTION_TRIGGER_NOTICE, SLA_POLICY_STATUS_LABELS } from '$lib/types/sla-policy';
	import { formatNumericDate, formatNumericDateTime } from '$lib/utils/dates';

	type PageInfo = {
		page: number;
		pageSize: number;
		total: number;
		totalPages: number;
	};

	interface Props {
		versions: SlaPolicyVersionSummary[];
		historyQuery: SlaPolicyHistoryQuery;
		pageInfo: PageInfo | null;
		loadError: SlaPolicyLoadError | null;
		detail: SlaPolicyView | null;
		detailError: SlaPolicyLoadError | null;
		canEdit: boolean;
		actorNames?: Record<string, string>;
	}

	let {
		versions,
		historyQuery,
		pageInfo,
		loadError,
		detail,
		detailError,
		canEdit,
		actorNames = {}
	}: Props = $props();

	const uid = $props.id();

	const historyPath = resolve('/(admin)/configuracoes');

	const stateOptions = [
		{ value: 'all', label: 'Todas' },
		...(['draft', 'active', 'superseded'] as const).map((state) => ({
			value: state,
			label: SLA_POLICY_STATUS_LABELS[state]
		}))
	];

	const currentPage = $derived(pageInfo?.page ?? 1);
	const pageSize = $derived(pageInfo && pageInfo.pageSize > 0 ? pageInfo.pageSize : 20);
	const total = $derived(pageInfo?.total ?? versions.length);
	const startItem = $derived(total === 0 ? 0 : (currentPage - 1) * pageSize + 1);
	const endItem = $derived(Math.min(currentPage * pageSize, total));

	let activationVersion = $state<SlaPolicyVersionSummary | null>(null);
	let activationRequestId = $state<string | null>(null);
	let activationDetail = $state<SlaPolicyView | null>(null);
	let activationError = $state<string | null>(null);
	let activationPending = $state(false);
	let activationJustification = $state('');
	let detailLoading = $state(false);
	type ActivationResult = {
		versionNumber: number;
		effectiveAt: string | null;
		cutoffAt: string | null;
		reactivated: boolean;
	};

	let activatedResult = $state<ActivationResult | null>(null);
	let activationResultTimer: ReturnType<typeof setTimeout> | undefined;

	function clearActivationResult(): void {
		if (activationResultTimer) clearTimeout(activationResultTimer);
		activationResultTimer = undefined;
		activatedResult = null;
	}

	function showActivationResult(result: ActivationResult): void {
		clearActivationResult();
		activatedResult = result;
		activationResultTimer = setTimeout(() => {
			activatedResult = null;
			activationResultTimer = undefined;
		}, 6000);
	}

	onDestroy(clearActivationResult);

	// Vigência/corte exibidos na confirmação vêm do backend: o detalhe buscado
	// ao abrir o diálogo é autoritativo; o resumo da lista só entra se o
	// detalhe não carregou. No rascunho, o backend ainda não os registrou.
	const activationEffectiveFrom = $derived(
		activationDetail ? activationDetail.effectiveAt : (activationVersion?.effectiveFrom ?? null)
	);
	const activationCutoverAt = $derived(
		activationDetail ? activationDetail.cutoffAt : (activationVersion?.cutoverAt ?? null)
	);
	const isReactivation = $derived(activationVersion?.state === 'superseded');

	function buildParams(overrides: Record<string, string | null>): string {
		const params = new SvelteURLSearchParams(page.url.searchParams);

		for (const [key, value] of Object.entries(overrides)) {
			if (value === null || value === 'all') {
				params.delete(key);
			} else {
				params.set(key, value);
			}
		}

		const query = params.toString();

		return query ? `?${query}` : '';
	}

	function navigate(target: string, replaceState = false) {
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		void goto(target, { keepFocus: true, noScroll: true, replaceState });
	}

	function handleFilterChange(nextState: string) {
		clearActivationResult();
		navigate(`${historyPath}${buildParams({ page: null, state: nextState })}`);
	}

	function goToPage(nextPage: number) {
		navigate(`${historyPath}${buildParams({ page: nextPage > 1 ? String(nextPage) : null })}`);
	}

	function showDetail(versionId: number) {
		navigate(`${historyPath}${buildParams({ versao: String(versionId) })}`);
	}

	function closeDetail() {
		navigate(`${historyPath}${buildParams({ versao: null })}`, true);
	}

	async function openActivation(version: SlaPolicyVersionSummary) {
		const requestId = String(version.versionId);
		activationVersion = version;
		activationRequestId = requestId;
		activationDetail = null;
		activationError = null;
		activationJustification = '';
		clearActivationResult();
		detailLoading = true;

		if (detail && detail.id === requestId) {
			activationDetail = detail;
			detailLoading = false;
			return;
		}

		const result = await loadSlaPolicyVersionDetail(requestId);

		// Descarta respostas antigas: a seleção pode ter mudado enquanto a busca estava em voo.
		if (
			activationVersion === null ||
			activationRequestId !== requestId ||
			String(activationVersion.versionId) !== requestId
		) {
			return;
		}

		activationDetail = result.ok ? result.data : null;
		if (!result.ok) {
			activationError = result.error.message || 'Não foi possível carregar a versão.';
		}
		detailLoading = false;
	}

	function closeActivation() {
		activationVersion = null;
		activationRequestId = null;
		activationDetail = null;
		activationError = null;
		activationJustification = '';
		detailLoading = false;
	}

	async function confirmActivation() {
		const version = activationVersion;
		if (!version || activationPending || detailLoading) return;

		const reactivating = version.state === 'superseded';

		activationPending = true;
		activationError = null;
		const result = await activateSlaPolicyVersion(
			String(version.versionId),
			reactivating ? activationJustification : undefined
		);
		activationPending = false;

		if (result.ok) {
			showActivationResult({
				versionNumber: result.data.versionNumber,
				effectiveAt: result.data.effectiveAt ?? null,
				cutoffAt: result.data.cutoffAt ?? null,
				reactivated: reactivating
			});
			closeActivation();
			void invalidateAll();
			return;
		}

		activationError =
			result.error.message || 'Não foi possível ativar a versão da política de SLA.';
	}
</script>

<section class="history" aria-label="Histórico de versões da política de SLA">
	<div class="toolbar">
		<div class="filter-box">
			<FilterSelect
				icon="filterList"
				label="Estado"
				ariaLabel="Filtrar versões por estado"
				value={historyQuery.state ?? 'all'}
				options={stateOptions}
				clearValue="all"
				onchange={handleFilterChange}
			/>
		</div>
		{#if total > 0}
			<p class="count">
				Exibindo {startItem}–{endItem} de {total} versões
			</p>
		{/if}
	</div>

	<p class="notice">{SLA_CONSUMPTION_TRIGGER_NOTICE}</p>

	{#if loadError}
		<div class="state-box error" aria-live="polite">
			<p><strong>Não foi possível carregar o histórico de versões da política de SLA.</strong></p>
			<p>{loadError.message}</p>
			<Button variant="outline-neutral" onclick={() => void invalidateAll()}>
				Tentar novamente
			</Button>
		</div>
	{:else if versions.length === 0}
		<div class="state-box" aria-live="polite">
			<p>Nenhuma versão da política de SLA foi encontrada para o filtro selecionado.</p>
		</div>
	{:else}
		<ul class="version-list">
			{#each versions as version (version.versionId)}
				<li class="version-row">
					<div class="version-info">
						<div class="version-header">
							<span class="version-title">Versão {version.versionNumber}</span>
							<span class="version-status">{SLA_POLICY_STATUS_LABELS[version.state]}</span>
						</div>
						<p class="version-meta">{version.justification}</p>
						<p class="version-meta">
							Criada por {actorNames[version.createdBy] ?? version.createdBy} em {formatNumericDateTime(
								version.createdAt
							)}
						</p>
						{#if version.effectiveFrom}
							<p class="version-meta">Vigência: {formatNumericDate(version.effectiveFrom)}</p>
						{/if}
						{#if version.cutoverAt}
							<p class="version-meta">
								Data de corte: {formatNumericDateTime(version.cutoverAt)}
							</p>
						{/if}
					</div>
					<div class="version-actions">
						<Button variant="outline-neutral" onclick={() => showDetail(version.versionId)}>
							Ver detalhe
						</Button>
						{#if version.state === 'draft' && canEdit}
							<Button variant="primary" onclick={() => void openActivation(version)}>Ativar</Button>
						{:else if version.state === 'superseded' && canEdit}
							<Button variant="primary" onclick={() => void openActivation(version)}>
								Reativar
							</Button>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	{/if}

	<div class="table-footer">
		<Pagination {currentPage} totalPages={pageInfo?.totalPages ?? 1} onpagechange={goToPage} />
	</div>

	{#if detail || detailError}
		<SlaVersionDetailModal {detail} error={detailError} {actorNames} onclose={closeDetail} />
	{/if}
</section>

<ConfirmDialog
	open={activationVersion !== null}
	title={isReactivation ? 'Reativar versão da política' : 'Ativar versão da política'}
	description={isReactivation
		? 'A reativação torna esta versão vigente novamente e marca a anterior como substituída. O conteúdo dela não muda.'
		: 'A ativação torna esta versão vigente e marca a anterior como substituída. A versão é imutável.'}
	confirmLabel={detailLoading
		? 'Carregando…'
		: activationPending
			? isReactivation
				? 'Reativando…'
				: 'Ativando…'
			: isReactivation
				? 'Confirmar reativação'
				: 'Confirmar ativação'}
	confirmDisabled={detailLoading ||
		activationPending ||
		(isReactivation && activationJustification.trim().length === 0)}
	onConfirm={confirmActivation}
	onClose={closeActivation}
>
	{#snippet details()}
		<div class="confirmation-details">
			<p>Versão: {activationVersion?.versionNumber ?? '—'}</p>
			<p>Justificativa: {activationVersion?.justification ?? '—'}</p>
			<p>Vigência: {formatNumericDate(activationEffectiveFrom ?? null)}</p>
			<p>Data de corte: {formatNumericDateTime(activationCutoverAt ?? null)}</p>
			{#if isReactivation}
				<p class="confirmation-note">
					A vigência e a data de corte exibidas são da ativação anterior; novas datas serão
					registradas no momento da reativação.
				</p>
			{/if}
			{#if !detailLoading && (!activationEffectiveFrom || !activationCutoverAt)}
				<p class="confirmation-note">
					Vigência e data de corte são registradas pelo backend no momento da ativação.
				</p>
			{/if}
			{#if isReactivation}
				<div class="field">
					<label class="label" for="{uid}-activation-justification">
						Justificativa da reativação <span aria-hidden="true">*</span>
					</label>
					<textarea
						id="{uid}-activation-justification"
						class="textarea"
						rows="2"
						maxlength="1000"
						required
						bind:value={activationJustification}
						placeholder="Descreva o motivo da reativação"
						aria-describedby="{uid}-activation-justification-hint"></textarea>
					<p id="{uid}-activation-justification-hint" class="confirmation-note">
						Obrigatória — registrada na auditoria desta reativação.
					</p>
				</div>
			{/if}
			<div aria-live="polite">
				{#if activationError}
					<p class="confirmation-error">{activationError}</p>
				{/if}
			</div>
		</div>
	{/snippet}
</ConfirmDialog>

{#if activatedResult}
	<section
		class="activation-result"
		aria-live="polite"
		aria-label={activatedResult.reactivated ? 'Versão reativada' : 'Versão ativada'}
	>
		<h3>{activatedResult.reactivated ? 'Versão reativada' : 'Versão ativada'}</h3>
		<p>Versão {activatedResult.versionNumber}</p>
		<p>Vigência registrada: {formatNumericDate(activatedResult.effectiveAt)}</p>
		<p>Data de corte registrada: {formatNumericDateTime(activatedResult.cutoffAt)}</p>
		<Button variant="outline-neutral" onclick={clearActivationResult}>Fechar</Button>
	</section>
{/if}

<style>
	.history {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
		padding-top: var(--spacing-md);
		border-top: 1px solid var(--white-gray);
	}
	.toolbar {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--spacing-md);
	}
	.filter-box {
		flex: 0 1 320px;
		width: 100%;
		max-width: 320px;
		min-width: 0;
	}
	.count {
		margin: 0;
		font: var(--label);
		font-size: 12px;
		color: var(--gray);
		white-space: nowrap;
	}
	.notice {
		margin: 0;
		font-size: 12px;
		color: var(--gray);
		line-height: 1.5;
	}
	.state-box {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		padding: var(--spacing-md);
		border: 1px solid var(--white-gray);
		border-radius: var(--radius-sm);
		background: var(--white);
	}
	.state-box.error {
		border-color: var(--status-error);
		background: var(--status-error-bg);
	}
	.state-box p {
		margin: 0;
		font-size: 14px;
		color: var(--text-color-primary);
	}
	.version-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
	}
	.version-row {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--spacing-md);
		flex-wrap: wrap;
		padding: var(--spacing-sm);
		border: 1px solid var(--white-gray);
		border-radius: var(--radius-sm);
		background: var(--white);
	}
	.version-info {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
		flex: 1 1 280px;
		min-width: 0;
	}
	.version-header {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);
		flex-wrap: wrap;
	}
	.version-title {
		font: var(--label);
		color: var(--text-color-primary);
	}
	.version-status {
		padding: 2px var(--spacing-sm);
		border: 1px solid var(--white-gray);
		border-radius: var(--radius-sm);
		font-size: 12px;
		color: var(--gray);
	}
	.version-meta {
		margin: 0;
		font-size: 13px;
		color: var(--gray);
		word-break: break-word;
	}
	.version-actions {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);
		flex-wrap: wrap;
		margin-left: auto;
	}
	.table-footer {
		display: flex;
		justify-content: flex-end;
	}
	.confirmation-details {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
		font-size: 13px;
	}
	.confirmation-details p {
		margin: 0;
	}
	.confirmation-error {
		color: var(--status-red);
	}
	.confirmation-note {
		margin: 0;
		font-size: 12px;
		color: var(--gray);
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
	}
	.label {
		font: var(--label);
		color: var(--text-color-primary);
	}
	.textarea {
		width: 100%;
		box-sizing: border-box;
		padding: var(--spacing-sm) var(--spacing-md);
		border: var(--border-default);
		border-radius: var(--radius-sm);
		font: var(--paragrafo);
		color: var(--text-color-primary);
		background: var(--white);
		resize: vertical;
	}
	.textarea:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}
	.activation-result {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--spacing-xs);
		margin-top: var(--spacing-md);
		padding: var(--spacing-md);
		border: 1px solid var(--status-green);
		border-radius: var(--radius-sm);
		background: var(--white);
	}
	.activation-result h3 {
		margin: 0;
		font: var(--h4);
		color: var(--text-color-primary);
	}
	.activation-result p {
		margin: 0;
		font-size: 13px;
		color: var(--text-color-primary);
	}
	@media (max-width: 800px) {
		.toolbar {
			flex-direction: column;
			align-items: stretch;
		}
		.filter-box {
			max-width: none;
		}
		.table-footer {
			justify-content: flex-start;
		}
	}
</style>
