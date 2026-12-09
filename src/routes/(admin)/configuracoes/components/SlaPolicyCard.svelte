<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import Button from '$lib/components/Button.svelte';
	import InfoTip from '$lib/components/InfoTip.svelte';
	import { has } from '$lib/services/access.service';
	import type {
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

	const canEdit = $derived(has('sla_policy:manage', page.data.user));
	const loadFailed = $derived(loadError !== null);
	const readOnly = $derived(loadFailed || !canEdit);
</script>

<SettingsCard
	iconName="schedule"
	title="9. Política de SLA"
	description="Consulte a versão vigente e crie uma nova versão da política de SLA."
>
	{#snippet titleAddon()}
		<InfoTip
			label="Como funciona a política de SLA"
			text="A política define metas por etapa e prioridade. Alterações criam uma nova versão imutável; o frontend não calcula prazos nem dias úteis."
		/>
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
			<div class="summary-grid">
				<div>
					<span class="k">Status</span>
					<span class="v">{SLA_POLICY_STATUS_LABELS[initial.status]}</span>
				</div>
				<div>
					<span class="k">Versão</span><span class="v">{initial.versionNumber}</span>
				</div>
				<div>
					<span class="k">Vigência</span><span class="v">{initial.effectiveAt ?? '—'}</span>
				</div>
				<div>
					<span class="k">Data de corte</span><span class="v">{initial.cutoffAt ?? '—'}</span>
				</div>
			</div>
			<div class="summary-grid">
				<div><span class="k">Fuso</span><span class="v">{initial.calendar.timezone}</span></div>
				<div>
					<span class="k">Expediente</span>
					<span class="v">
						{initial.calendar.intervals
							.map(
								(i) => `${SLA_WEEKDAY_LABELS[i.weekday] ?? i.weekday}: ${i.startTime}-${i.endTime}`
							)
							.join(' / ') || '—'}
					</span>
				</div>
				<div>
					<span class="k">Feriados cadastrados</span>
					<span class="v">{initial.calendar.holidays.length}</span>
				</div>
			</div>
		</section>
	{/if}

	{#key initial?.id}
		<SlaPolicyEditor {initial} {loadFailed} {readOnly} />
	{/key}

	<SlaPolicyHistory
		{versions}
		{historyQuery}
		{pageInfo}
		loadError={historyLoadError}
		{detail}
		{detailError}
		{canEdit}
	/>
</SettingsCard>

<style>
	.state-box {
		padding: var(--spacing-md);
		border: 1px solid var(--white-gray);
		border-radius: var(--radius-sm);
		background: var(--white);
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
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
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		padding: var(--spacing-md);
		border: 1px solid var(--white-gray);
		border-radius: var(--radius-sm);
		background: var(--white);
	}
	.summary-grid {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: var(--spacing-md);
	}
	.k {
		display: block;
		font-size: 12px;
		color: var(--gray);
	}
	.v {
		display: block;
		font-size: 14px;
		color: var(--text-color-primary);
		word-break: break-word;
	}
	@media (max-width: 900px) {
		.summary-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
