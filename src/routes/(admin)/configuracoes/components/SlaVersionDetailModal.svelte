<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import {
		SLA_ASSIGNMENT_CONTEXTS,
		SLA_ASSIGNMENT_CONTEXT_LABELS,
		SLA_HOLIDAY_SCOPE_LABELS,
		SLA_POLICY_STATUS_LABELS,
		SLA_PRIORITIES,
		SLA_PRIORITY_LABELS,
		SLA_STAGES,
		SLA_STAGE_LABELS,
		type SlaMatrixValues,
		type SlaPolicyLoadError,
		type SlaPolicyView
	} from '$lib/types/sla-policy';
	import { formatNumericDate, formatNumericDateTime } from '$lib/utils/dates';
	import { formatSlaInterval, formatSlaTimezone, groupSlaIntervals } from '$lib/utils/sla-format';

	interface Props {
		detail: SlaPolicyView | null;
		error: SlaPolicyLoadError | null;
		actorNames?: Record<string, string>;
		onclose: () => void;
	}

	let { detail, error, actorNames = {}, onclose }: Props = $props();

	const enabledStages = $derived(
		detail ? SLA_STAGES.filter((stage) => detail.slaEnabled[stage]) : []
	);
	const intervalGroups = $derived(detail ? groupSlaIntervals(detail.calendar.intervals) : []);
	const triggerGroups = $derived(
		detail
			? SLA_STAGES.map((stage) => ({
					stage,
					label: SLA_STAGE_LABELS[stage],
					triggers: detail.consumptionTriggers.filter((trigger) => trigger.stageKey === stage)
				})).filter((group) => group.triggers.length > 0)
			: []
	);
</script>

<Modal title={`Detalhe da versão ${detail?.versionNumber ?? '—'}`} size="lg" {onclose} trapFocus>
	<div class="detail-content">
		{#if error}
			<div class="alert" role="alert">
				<p>{error.message || 'Não foi possível carregar o detalhe da versão.'}</p>
			</div>
		{:else if !detail}
			<p class="muted" role="status">O detalhe desta versão não está disponível.</p>
		{:else}
			<section class="block" aria-label="Identificação">
				<h4>Identificação</h4>
				<dl class="meta-grid">
					<div class="meta-item">
						<dt>Versão</dt>
						<dd>{detail.versionNumber}</dd>
					</div>
					<div class="meta-item">
						<dt>Estado</dt>
						<dd><span class="status-badge">{SLA_POLICY_STATUS_LABELS[detail.status]}</span></dd>
					</div>
					<div class="meta-item wide">
						<dt>Justificativa</dt>
						<dd>{detail.justification ?? '—'}</dd>
					</div>
					<div class="meta-item">
						<dt>Criada por</dt>
						<dd>
							{detail.createdBy ? (actorNames[detail.createdBy] ?? detail.createdBy) : '—'}
						</dd>
					</div>
					<div class="meta-item">
						<dt>Criada em</dt>
						<dd>{formatNumericDateTime(detail.createdAt ?? null)}</dd>
					</div>
					<div class="meta-item">
						<dt>Vigência</dt>
						<dd>{formatNumericDate(detail.effectiveAt ?? null)}</dd>
					</div>
					<div class="meta-item">
						<dt>Data de corte</dt>
						<dd>{formatNumericDateTime(detail.cutoffAt ?? null)}</dd>
					</div>
				</dl>
			</section>

			<section class="block" aria-label="Etapas com SLA habilitado">
				<h4>Etapas com SLA habilitado</h4>
				{#if enabledStages.length > 0}
					<ul class="pill-list">
						{#each enabledStages as stage (stage)}
							<li class="pill">{SLA_STAGE_LABELS[stage]}</li>
						{/each}
					</ul>
				{:else}
					<p class="muted">Nenhuma etapa com SLA habilitado.</p>
				{/if}
			</section>

			<section class="block" aria-label="Metas por etapa e prioridade">
				<h4>Metas por etapa e prioridade</h4>
				<div class="matrix-grid">
					{#snippet priorityMatrix(title: string, values: SlaMatrixValues)}
						<div class="matrix-block">
							<span class="matrix-title">{title}</span>
							<ul class="matrix-values">
								{#each SLA_PRIORITIES as priority (priority)}
									<li>{SLA_PRIORITY_LABELS[priority]}: {values[priority]} h</li>
								{/each}
							</ul>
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
			</section>

			<section class="block" aria-label="Desenvolvimento manual">
				<h4>Desenvolvimento manual</h4>
				<dl class="meta-grid meta-grid-three">
					<div class="meta-item">
						<dt>Mínimo</dt>
						<dd>{detail.development.minHours} h</dd>
					</div>
					<div class="meta-item">
						<dt>Padrão</dt>
						<dd>{detail.development.defaultHours} h</dd>
					</div>
					<div class="meta-item">
						<dt>Máximo</dt>
						<dd>{detail.development.maxHours} h</dd>
					</div>
				</dl>
			</section>

			<section class="block" aria-label="Calendário">
				<h4>Calendário</h4>
				<p class="line">
					<span class="label">Fuso:</span>
					{formatSlaTimezone(detail.calendar.timezone)}
				</p>

				{#if intervalGroups.length > 0}
					<ul class="value-list">
						{#each intervalGroups as group (group.weekday)}
							<li>
								<span class="label">{group.label}</span>
								<span>{group.intervals.map(formatSlaInterval).join(', ')}</span>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="muted">Nenhum intervalo de expediente registrado.</p>
				{/if}

				{#if detail.calendar.holidays.length > 0}
					<h5>Feriados</h5>
					<ul class="value-list">
						{#each detail.calendar.holidays as holiday, index (index)}
							<li>
								<span class="label">{formatNumericDate(holiday.date)}</span>
								<span>
									{holiday.name} ({SLA_HOLIDAY_SCOPE_LABELS[holiday.scope]}{holiday.scopeValue
										? `: ${holiday.scopeValue}`
										: ''}){holiday.description ? ` — ${holiday.description}` : ''}
								</span>
							</li>
						{/each}
					</ul>
				{/if}
			</section>

			<section class="block" aria-label="Gatilhos de consumo">
				<h4>Gatilhos de consumo</h4>
				{#if triggerGroups.length > 0}
					<ul class="value-list">
						{#each triggerGroups as group (group.stage)}
							<li>
								<span class="label">{group.label}</span>
								<span class="trigger-values">
									{#each group.triggers as trigger, index (index)}
										<span class="percent">{trigger.thresholdPercent}%</span>
									{/each}
								</span>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="muted">Nenhum gatilho de consumo registrado.</p>
				{/if}
			</section>
		{/if}

		<div class="footer">
			<Button variant="outline-neutral" onclick={onclose}>Fechar detalhes</Button>
		</div>
	</div>
</Modal>

<style>
	.detail-content {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-lg);
	}

	.alert {
		padding: var(--spacing-md);
		border: 1px solid var(--status-red);
		border-radius: var(--radius-sm);
		background: var(--white);
	}

	.alert p {
		margin: 0;
		font: var(--paragrafo);
		color: var(--status-red);
	}

	.muted,
	.line {
		margin: 0;
		font: var(--paragrafo);
		color: var(--gray);
	}

	.block {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		padding-bottom: var(--spacing-md);
		border-bottom: 1px solid var(--white-gray);
	}

	.block:last-of-type {
		border-bottom: none;
		padding-bottom: 0;
	}

	h4,
	h5 {
		margin: 0;
		font: var(--label);
		color: var(--text-color-primary);
	}

	h5 {
		margin-top: var(--spacing-sm);
	}

	.status-badge {
		display: inline-block;
		padding: 2px var(--spacing-sm);
		border: 1px solid var(--white-gray);
		border-radius: var(--radius-sm);
		background: var(--white);
		font: var(--label);
		color: var(--text-color-primary);
	}

	.meta-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
		gap: var(--spacing-sm) var(--spacing-md);
		margin: 0;
	}

	.meta-grid-three {
		grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
	}

	.meta-item {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.meta-item.wide {
		grid-column: 1 / -1;
	}

	dt {
		font: var(--label);
		font-size: 12px;
		color: var(--gray);
	}

	dd {
		margin: 0;
		font-size: 13px;
		color: var(--text-color-primary);
		word-break: break-word;
	}

	.pill-list {
		display: flex;
		flex-wrap: wrap;
		gap: var(--spacing-sm);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.pill {
		padding: var(--spacing-xs) var(--spacing-sm);
		border: 1px solid var(--white-gray);
		border-radius: var(--radius-sm);
		background: var(--white);
		font-size: 13px;
		color: var(--text-color-primary);
	}

	.matrix-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
		gap: var(--spacing-sm);
	}

	.matrix-block {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
		padding: var(--spacing-sm);
		border: 1px solid var(--white-gray);
		border-radius: var(--radius-sm);
		background: var(--white);
	}

	.matrix-title {
		font: var(--label);
		color: var(--text-color-primary);
	}

	.matrix-values {
		display: flex;
		flex-direction: column;
		gap: 2px;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 12px;
		color: var(--gray);
	}

	.value-list {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.value-list li {
		display: grid;
		grid-template-columns: minmax(120px, 180px) minmax(0, 1fr);
		gap: var(--spacing-sm);
		font-size: 13px;
		color: var(--text-color-primary);
		word-break: break-word;
	}

	.label {
		color: var(--gray);
	}

	.trigger-values {
		display: flex;
		flex-wrap: wrap;
		gap: var(--spacing-xs);
	}

	.percent {
		padding: 2px var(--spacing-sm);
		border: 1px solid var(--white-gray);
		border-radius: var(--radius-sm);
		background: var(--white);
		font: var(--label);
		color: var(--text-color-primary);
	}

	.footer {
		display: flex;
		justify-content: flex-end;
		padding-top: var(--spacing-sm);
		border-top: 1px solid var(--white-gray);
	}

	@media (max-width: 600px) {
		.meta-grid,
		.matrix-grid {
			grid-template-columns: 1fr;
		}

		.value-list li {
			grid-template-columns: 1fr;
			gap: 2px;
		}
	}
</style>
