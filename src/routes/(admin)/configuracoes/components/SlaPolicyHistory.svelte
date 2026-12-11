<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { SvelteURLSearchParams } from 'svelte/reactivity';

	import Button from '$lib/components/Button.svelte';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import FilterSelect from '$lib/components/FilterSelect.svelte';
	import Pagination from '$lib/components/tables/Pagination.svelte';
	import {
		activateSlaPolicyVersion,
		loadSlaPolicyVersionDetail
	} from '$lib/config/sla-policy.service';
	import type {
		SlaMatrixValues,
		SlaPolicyHistoryQuery,
		SlaPolicyLoadError,
		SlaPolicyVersionSummary,
		SlaPolicyView
	} from '$lib/types/sla-policy';
	import {
		SLA_ASSIGNMENT_CONTEXTS,
		SLA_ASSIGNMENT_CONTEXT_LABELS,
		SLA_CONSUMPTION_TRIGGER_NOTICE,
		SLA_HOLIDAY_SCOPE_LABELS,
		SLA_POLICY_STATUS_LABELS,
		SLA_PRIORITIES,
		SLA_PRIORITY_LABELS,
		SLA_STAGE_LABELS,
		SLA_WEEKDAY_LABELS
	} from '$lib/types/sla-policy';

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
	}

	let { versions, historyQuery, pageInfo, loadError, detail, detailError, canEdit }: Props =
		$props();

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
	let detailLoading = $state(false);
	let activatedResult = $state<{
		versionNumber: number;
		effectiveAt: string | null;
		cutoffAt: string | null;
	} | null>(null);

	// Vigência/corte exibidos na confirmação vêm do backend: o detalhe buscado
	// ao abrir o diálogo é autoritativo; o resumo da lista só entra se o
	// detalhe não carregou. No rascunho, o backend ainda não os registrou.
	const activationEffectiveFrom = $derived(
		activationDetail ? activationDetail.effectiveAt : (activationVersion?.effectiveFrom ?? null)
	);
	const activationCutoverAt = $derived(
		activationDetail ? activationDetail.cutoffAt : (activationVersion?.cutoverAt ?? null)
	);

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
		activatedResult = null;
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
		activatedResult = null;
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
		detailLoading = false;
	}

	async function confirmActivation() {
		const version = activationVersion;
		if (!version || activationPending || detailLoading) return;

		activationPending = true;
		activationError = null;
		const result = await activateSlaPolicyVersion(String(version.versionId));
		activationPending = false;

		if (result.ok) {
			activatedResult = {
				versionNumber: result.data.versionNumber,
				effectiveAt: result.data.effectiveAt ?? null,
				cutoffAt: result.data.cutoffAt ?? null
			};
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
						<span class="version-title">Versão {version.versionNumber}</span>
						<span class="version-status">{SLA_POLICY_STATUS_LABELS[version.state]}</span>
						<span class="version-meta">{version.justification}</span>
						<span class="version-meta">Criada por {version.createdBy} em {version.createdAt}</span>
						{#if version.effectiveFrom}
							<span class="version-meta">Vigência: {version.effectiveFrom}</span>
						{/if}
						{#if version.cutoverAt}
							<span class="version-meta">Data de corte: {version.cutoverAt}</span>
						{/if}
					</div>
					<div class="version-actions">
						<Button variant="outline-neutral" onclick={() => showDetail(version.versionId)}>
							Ver detalhe
						</Button>
						{#if version.state === 'draft' && canEdit}
							<Button variant="primary" onclick={() => void openActivation(version)}>Ativar</Button>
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
		<section class="detail" aria-label="Detalhe da versão da política de SLA">
			<div class="detail-header">
				<h3>Detalhe da versão {detail?.versionNumber ?? '—'}</h3>
				<Button variant="outline-neutral" onclick={closeDetail}>Fechar detalhe</Button>
			</div>

			{#if detailError}
				<p class="detail-error" aria-live="polite">
					{detailError.message || 'Não foi possível carregar o detalhe da versão.'}
				</p>
			{/if}

			{#if detail}
				<div class="detail-grid">
					<div>
						<span class="k">Status</span><span>{SLA_POLICY_STATUS_LABELS[detail.status]}</span>
					</div>
					<div><span class="k">Justificativa</span><span>{detail.justification ?? '—'}</span></div>
					<div><span class="k">Vigência</span><span>{detail.effectiveAt ?? '—'}</span></div>
					<div><span class="k">Data de corte</span><span>{detail.cutoffAt ?? '—'}</span></div>
					<div><span class="k">Criada por</span><span>{detail.createdBy ?? '—'}</span></div>
					<div><span class="k">Criada em</span><span>{detail.createdAt ?? '—'}</span></div>
				</div>

				<h4>Metas por etapa e prioridade</h4>
				<div class="matrix-grid">
					{#snippet priorityMatrix(title: string, values: SlaMatrixValues)}
						<div class="matrix-block">
							<span class="matrix-title">{title}</span>
							<span class="matrix-values">
								{#each SLA_PRIORITIES as priority (priority)}
									{SLA_PRIORITY_LABELS[priority]}: {values[priority]} h
								{/each}
							</span>
						</div>
					{/snippet}

					{#each SLA_ASSIGNMENT_CONTEXTS as context (context)}
						{@render priorityMatrix(
							SLA_ASSIGNMENT_CONTEXT_LABELS[context],
							detail.matrix.assignment[context === 'assignment_triage' ? 'triage' : 'mapping']
						)}
					{/each}
					{#each ['triage', 'mapping', 'homologation'] as const as stage (stage)}
						{@render priorityMatrix(SLA_STAGE_LABELS[stage], detail.matrix[stage])}
					{/each}
				</div>

				<h4>Desenvolvimento</h4>
				<p class="detail-line">
					Mínimo: {detail.development.minHours} h; Padrão: {detail.development.defaultHours} h; Máximo:
					{detail.development.maxHours} h
				</p>

				<h4>Calendário</h4>
				<p class="detail-line">Fuso: {detail.calendar.timezone}</p>
				<ul class="detail-list">
					{#each detail.calendar.intervals as interval, index (index)}
						<li>
							{SLA_WEEKDAY_LABELS[interval.weekday] ?? String(interval.weekday)}:
							{interval.startTime}–{interval.endTime}
						</li>
					{/each}
				</ul>
				{#if detail.calendar.holidays.length > 0}
					<ul class="detail-list">
						{#each detail.calendar.holidays as holiday, index (index)}
							<li>
								{holiday.date} — {SLA_HOLIDAY_SCOPE_LABELS[holiday.scope]}{holiday.scopeValue
									? ` (${holiday.scopeValue})`
									: ''}: {holiday.description}
							</li>
						{/each}
					</ul>
				{/if}

				<h4>Gatilhos de consumo</h4>
				<ul class="detail-list">
					{#each detail.consumptionTriggers as trigger, index (index)}
						<li>{SLA_STAGE_LABELS[trigger.stageKey]}: {trigger.thresholdPercent}%</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/if}
</section>

<ConfirmDialog
	open={activationVersion !== null}
	title="Ativar versão da política"
	description="A ativação torna esta versão vigente e marca a anterior como substituída. A versão é imutável."
	confirmLabel={detailLoading
		? 'Carregando…'
		: activationPending
			? 'Ativando…'
			: 'Confirmar ativação'}
	confirmDisabled={detailLoading || activationPending}
	onConfirm={confirmActivation}
	onClose={closeActivation}
>
	{#snippet details()}
		<div class="confirmation-details">
			<p>Versão: {activationVersion?.versionNumber ?? '—'}</p>
			<p>Justificativa: {activationVersion?.justification ?? '—'}</p>
			<p>Vigência: {activationEffectiveFrom ?? '—'}</p>
			<p>Data de corte: {activationCutoverAt ?? '—'}</p>
			{#if !detailLoading && (!activationEffectiveFrom || !activationCutoverAt)}
				<p class="confirmation-note">
					Vigência e data de corte são registradas pelo backend no momento da ativação.
				</p>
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
	<section class="activation-result" aria-live="polite" aria-label="Versão ativada">
		<h3>Versão ativada</h3>
		<p>Versão {activatedResult.versionNumber}</p>
		<p>Vigência registrada: {activatedResult.effectiveAt ?? '—'}</p>
		<p>Data de corte registrada: {activatedResult.cutoffAt ?? '—'}</p>
		<Button variant="outline-neutral" onclick={() => (activatedResult = null)}>Fechar</Button>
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
	}
	.version-info {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
		gap: var(--spacing-xs) var(--spacing-md);
		min-width: 0;
	}
	.version-title {
		font: var(--label);
		color: var(--text-color-primary);
	}
	.version-status,
	.version-meta {
		font-size: 13px;
		color: var(--gray);
		word-break: break-word;
	}
	.version-actions {
		display: flex;
		gap: var(--spacing-sm);
		flex-wrap: wrap;
	}
	.table-footer {
		display: flex;
		justify-content: flex-end;
	}
	.detail {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		padding: var(--spacing-md);
		border: 1px solid var(--white-gray);
		border-radius: var(--radius-sm);
		background: var(--white);
	}
	.detail-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--spacing-md);
		flex-wrap: wrap;
	}
	.detail h3,
	.detail h4 {
		margin: 0;
		font: var(--label);
		color: var(--text-color-primary);
	}
	.detail-error {
		margin: 0;
		font-size: 13px;
		color: var(--status-red);
	}
	.detail-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
		gap: var(--spacing-sm) var(--spacing-md);
		font-size: 13px;
		color: var(--text-color-primary);
	}
	.k {
		display: block;
		font-size: 12px;
		color: var(--gray);
	}
	.matrix-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
		gap: var(--spacing-sm);
	}
	.matrix-block {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: var(--spacing-sm);
		border: 1px solid var(--white-gray);
		border-radius: var(--radius-sm);
	}
	.matrix-title {
		font: var(--label);
		color: var(--text-color-primary);
	}
	.matrix-values {
		font-size: 12px;
		color: var(--gray);
	}
	.detail-line {
		margin: 0;
		font-size: 13px;
		color: var(--text-color-primary);
	}
	.detail-list {
		margin: 0;
		padding-left: var(--spacing-lg);
		font-size: 13px;
		color: var(--text-color-primary);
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
	.activation-result {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--spacing-xs);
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
