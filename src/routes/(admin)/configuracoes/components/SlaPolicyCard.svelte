<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import Button from '$lib/components/Button.svelte';
	import InfoTip from '$lib/components/InfoTip.svelte';
	import { activateSlaPolicyVersion } from '$lib/config/sla-policy.service';
	import { has } from '$lib/services/access.service';
	import type {
		SlaPolicyLoadError,
		SlaPolicyVersionSummary,
		SlaPolicyView
	} from '$lib/types/sla-policy';
	import { SLA_POLICY_STATUS_LABELS } from '$lib/types/sla-policy';
	import SettingsCard from './SettingsCard.svelte';
	import SlaPolicyEditor from './SlaPolicyEditor.svelte';

	interface Props {
		initial: SlaPolicyView | null;
		loadError: SlaPolicyLoadError | null;
		historyLoadError?: SlaPolicyLoadError | null;
		versions: SlaPolicyVersionSummary[];
	}

	let { initial, loadError, historyLoadError = null, versions }: Props = $props();

	const canEdit = $derived(has('sla_policy:manage', page.data.user));
	const loadFailed = $derived(loadError !== null);
	const readOnly = $derived(loadFailed || !canEdit);

	let activationError = $state<string | null>(null);
	let activating = $state<number | null>(null);

	async function activate(version: SlaPolicyVersionSummary): Promise<void> {
		if (!canEdit || version.state !== 'draft') return;
		activating = version.versionId;
		activationError = null;
		const result = await activateSlaPolicyVersion(String(version.versionId));
		activating = null;
		if (result.ok) {
			await invalidateAll();
			return;
		}
		activationError =
			result.error.message || 'Não foi possível ativar a versão da política de SLA.';
	}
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
							.map((i) => `${i.weekday}: ${i.startTime}-${i.endTime}`)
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

	{#if historyLoadError}
		<div class="state-box error" aria-live="polite">
			<p><strong>Não foi possível carregar o histórico de versões da política de SLA.</strong></p>
			<p>{historyLoadError.message}</p>
			<Button variant="outline-neutral" onclick={() => invalidateAll()}>Tentar novamente</Button>
		</div>
	{/if}

	{#if versions.length > 0}
		<section class="versions" aria-label="Histórico de versões da política de SLA">
			<h3 class="versions-title">Versões da política</h3>
			<ul class="version-list">
				{#each versions as version (version.versionId)}
					<li class="version-row">
						<div class="version-info">
							<span class="version-title">Versão {version.versionNumber}</span>
							<span class="version-status">{SLA_POLICY_STATUS_LABELS[version.state]}</span>
							<span class="version-meta">{version.justification}</span>
							<span class="version-meta">Criada por {version.createdBy} em {version.createdAt}</span
							>
							{#if version.effectiveFrom}
								<span class="version-meta">Vigência: {version.effectiveFrom}</span>
							{/if}
							{#if version.cutoverAt}
								<span class="version-meta">Data de corte: {version.cutoverAt}</span>
							{/if}
						</div>
						{#if version.state === 'draft' && canEdit}
							<Button
								variant="outline-neutral"
								onclick={() => activate(version)}
								disabled={activating !== null}
							>
								Ativar
							</Button>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<div aria-live="polite">
		{#if activationError}
			<p class="activation-error">{activationError}</p>
		{/if}
	</div>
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
	.versions {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		padding-top: var(--spacing-md);
		border-top: 1px solid var(--white-gray);
	}
	.versions-title {
		margin: 0;
		font: var(--label);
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
	.version-status {
		font-size: 13px;
		color: var(--gray);
	}
	.version-meta {
		font-size: 13px;
		color: var(--text-color-primary);
		word-break: break-word;
	}
	.activation-error {
		margin: 0;
		font-size: 13px;
		color: var(--status-red);
	}
	@media (max-width: 900px) {
		.summary-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
