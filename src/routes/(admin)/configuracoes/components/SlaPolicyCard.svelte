<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import InfoTip from '$lib/components/InfoTip.svelte';
	import { has } from '$lib/services/access.service';
	import { formatNumericDate, formatNumericDateTime } from '$lib/utils/dates';
	import { formatSlaInterval, formatSlaTimezone, groupSlaIntervals } from '$lib/utils/sla-format';
	import type {
		SlaCalendarInterval,
		SlaPolicyHistoryPage,
		SlaPolicyHistoryQuery,
		SlaPolicyLoadError,
		SlaPolicyVersionSummary,
		SlaPolicyView
	} from '$lib/types/sla-policy';
	import { SLA_POLICY_STATUS_LABELS, SLA_WEEKDAY_LABELS } from '$lib/types/sla-policy';
	import SettingsCard from './SettingsCard.svelte';
	import SlaPolicyEditor from './SlaPolicyEditor.svelte';
	import SlaPolicyHistory from './SlaPolicyHistory.svelte';

	type PageInfo = Omit<SlaPolicyHistoryPage, 'items'>;

	interface Props {
		initial: SlaPolicyView | null;
		loadError: SlaPolicyLoadError | null;
		historyLoadError?: SlaPolicyLoadError | null;
		versions: SlaPolicyVersionSummary[];
		historyQuery?: SlaPolicyHistoryQuery;
		pageInfo?: PageInfo | null;
		detail?: SlaPolicyView | null;
		detailError?: SlaPolicyLoadError | null;
	}

	let {
		initial,
		loadError,
		historyLoadError = null,
		versions,
		historyQuery = {},
		pageInfo = null,
		detail = null,
		detailError = null
	}: Props = $props();

	const uid = $props.id();
	let activeTab = $state<'editor' | 'history'>(
		untrack(() => (detail || detailError ? 'history' : 'editor'))
	);

	const canEdit = $derived(has('sla_policy:manage', page.data.user));
	const loadFailed = $derived(loadError !== null);
	const readOnly = $derived(loadFailed || !canEdit);
	const totalVersions = $derived(pageInfo?.total ?? versions.length);

	function scheduleRows(intervals: SlaCalendarInterval[]): { label: string; times: string }[] {
		return groupSlaIntervals(intervals).map((group) => ({
			label: SLA_WEEKDAY_LABELS[group.weekday] ?? String(group.weekday),
			times: group.intervals.map(formatSlaInterval).join(', ')
		}));
	}
</script>

<SettingsCard iconName="schedule" title="9. Política de SLA">
	{#snippet titleAddon()}
		<div class="header-addon">
			{#if initial}
				<span class="version-badge">
					Versão {initial.versionNumber} • {SLA_POLICY_STATUS_LABELS[initial.status]}
				</span>
			{/if}
			<InfoTip
				label="Como funciona a política de SLA"
				text="A política define metas por etapa e prioridade. Alterações criam uma nova versão imutável; o frontend não calcula prazos nem dias úteis."
			/>
		</div>
	{/snippet}

	{#if loadError}
		<div class="state-box error" role="alert">
			<p><strong>Não foi possível carregar a política de SLA.</strong></p>
			<p>{loadError.message}</p>
			<Button variant="outline-neutral" onclick={() => invalidateAll()}>Tentar novamente</Button>
		</div>
	{:else if !initial}
		<div class="state-box" role="status">
			<p>Nenhuma versão vigente da política de SLA foi encontrada.</p>
		</div>
	{/if}

	{#if initial}
		<section class="summary" aria-label="Versão vigente da política de SLA">
			<div class="summary-strip">
				<div class="fact">
					<span class="k">Vigência</span>
					<span class="v">{formatNumericDate(initial.effectiveAt ?? null)}</span>
				</div>
				<div class="fact">
					<span class="k">Data de corte</span>
					<span class="v">{formatNumericDateTime(initial.cutoffAt ?? null)}</span>
				</div>
				<div class="fact">
					<span class="k">Fuso horário</span>
					<span class="v">{formatSlaTimezone(initial.calendar.timezone)}</span>
				</div>
				<div class="fact">
					<span class="k">Feriados</span>
					<span class="v">{initial.calendar.holidays.length}</span>
				</div>
				<div class="fact expediente">
					<span class="k">Expediente</span>
					{#if scheduleRows(initial.calendar.intervals).length > 0}
						<dl class="schedule-list">
							{#each scheduleRows(initial.calendar.intervals) as row (row.label)}
								<div class="schedule-row">
									<dt>{row.label}</dt>
									<dd>{row.times}</dd>
								</div>
							{/each}
						</dl>
					{:else}
						<span class="v">—</span>
					{/if}
				</div>
			</div>
		</section>
	{/if}

	<div class="tabs" role="tablist" aria-label="Seções da política de SLA">
		<button
			type="button"
			role="tab"
			id="{uid}-tab-editor"
			aria-controls="{uid}-panel-editor"
			aria-selected={activeTab === 'editor'}
			class={{ active: activeTab === 'editor' }}
			onclick={() => (activeTab = 'editor')}
		>
			Nova versão
		</button>
		<button
			type="button"
			role="tab"
			id="{uid}-tab-history"
			aria-controls="{uid}-panel-history"
			aria-selected={activeTab === 'history'}
			class={{ active: activeTab === 'history' }}
			onclick={() => (activeTab = 'history')}
		>
			Histórico ({totalVersions})
		</button>
	</div>

	{#if activeTab === 'editor'}
		<div role="tabpanel" id="{uid}-panel-editor" aria-labelledby="{uid}-tab-editor" tabindex="0">
			{#key initial?.id}
				<SlaPolicyEditor {initial} {loadFailed} {readOnly} />
			{/key}
		</div>
	{:else}
		<div role="tabpanel" id="{uid}-panel-history" aria-labelledby="{uid}-tab-history" tabindex="0">
			<SlaPolicyHistory
				{versions}
				{historyQuery}
				{pageInfo}
				loadError={historyLoadError}
				{detail}
				{detailError}
				{canEdit}
			/>
		</div>
	{/if}
</SettingsCard>

<style>
	.header-addon {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);
		flex-wrap: wrap;
	}
	.version-badge {
		display: inline-flex;
		align-items: center;
		padding: 2px 10px;
		border-radius: 999px;
		background: var(--status-success-bg);
		color: var(--status-success);
		font-size: 12px;
		white-space: nowrap;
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
	.summary {
		min-width: 0;
	}
	.summary-strip {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
		gap: var(--spacing-xs) var(--spacing-md);
		padding: var(--spacing-sm) var(--spacing-md);
		border-radius: var(--radius-sm);
		background: color-mix(in srgb, var(--white) 95%, #ffffff);
	}
	.fact {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}
	.expediente {
		grid-column: 1 / -1;
	}
	.schedule-list {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		column-gap: var(--spacing-lg);
		row-gap: 4px;
		margin: 0;
	}
	.schedule-row {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: var(--spacing-sm);
		align-items: baseline;
		min-width: 0;
	}
	.schedule-row dt {
		font-size: 13px;
		color: var(--gray);
	}
	.schedule-row dd {
		margin: 0;
		font-size: 13px;
		color: var(--text-color-primary);
		white-space: nowrap;
	}
	.k {
		font-size: 12px;
		color: var(--gray);
	}
	.v {
		font-size: 14px;
		color: var(--text-color-primary);
		line-height: 1.5;
	}
	.tabs {
		display: flex;
		gap: var(--spacing-lg);
		border-bottom: 1px solid var(--white-gray);
	}
	.tabs button {
		position: relative;
		padding: var(--spacing-sm) 2px;
		border: none;
		background: transparent;
		font: var(--label);
		color: var(--gray);
		cursor: pointer;
	}
	.tabs button.active {
		color: var(--secondary-color);
	}
	.tabs button.active::after {
		content: '';
		position: absolute;
		inset: auto 0 -1px;
		height: 2px;
		background: var(--secondary-color);
	}
	.tabs button:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}
	@media (max-width: 600px) {
		.summary-strip {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.schedule-list {
			grid-template-columns: 1fr;
		}
		.tabs {
			gap: var(--spacing-md);
		}
	}
</style>
