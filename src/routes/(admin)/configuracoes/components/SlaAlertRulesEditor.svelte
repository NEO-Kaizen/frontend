<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import {
		SLA_CONSUMPTION_TRIGGER_DEFAULT_THRESHOLDS,
		SLA_CONSUMPTION_TRIGGER_NOTICE,
		SLA_STAGES,
		SLA_STAGE_LABELS,
		type SlaConsumptionTrigger,
		type SlaStageEnabled,
		type SlaStageKey
	} from '$lib/types/sla-policy';

	interface Props {
		triggers: SlaConsumptionTrigger[];
		enabled: SlaStageEnabled;
		disabled?: boolean;
		onchange: (triggers: SlaConsumptionTrigger[]) => void;
	}

	let { triggers, enabled, disabled = false, onchange }: Props = $props();

	function snapshot(): SlaConsumptionTrigger[] {
		return $state.snapshot(triggers) as SlaConsumptionTrigger[];
	}

	function triggersFor(stage: SlaStageKey): { trigger: SlaConsumptionTrigger; index: number }[] {
		return triggers
			.map((trigger, index) => ({ trigger, index }))
			.filter((entry) => entry.trigger.stageKey === stage);
	}

	function updateThreshold(index: number, value: number): void {
		onchange(
			snapshot().map((trigger, position) =>
				position === index ? { ...trigger, thresholdPercent: value } : trigger
			)
		);
	}

	function removeTrigger(index: number): void {
		onchange(snapshot().filter((_, position) => position !== index));
	}

	function nextThreshold(stage: SlaStageKey): number | null {
		const used = new Set(triggersFor(stage).map((entry) => entry.trigger.thresholdPercent));
		for (const candidate of SLA_CONSUMPTION_TRIGGER_DEFAULT_THRESHOLDS) {
			if (!used.has(candidate)) return candidate;
		}
		for (let candidate = 1; candidate <= 100; candidate += 1) {
			if (!used.has(candidate)) return candidate;
		}
		return null;
	}

	function addTrigger(stage: SlaStageKey): void {
		const threshold = nextThreshold(stage);
		if (threshold === null) return;
		onchange([...snapshot(), { stageKey: stage, thresholdPercent: threshold }]);
	}
</script>

<div class="alert-editor">
	<p class="notice" title={SLA_CONSUMPTION_TRIGGER_NOTICE}>
		70% atenção • 90% notificação ao responsável • 100% notificação ao responsável e
		administradores. Alterar metas cria nova versão.
	</p>

	{#each SLA_STAGES as stage (stage)}
		<div class="stage-row">
			<span class="stage-name">
				{SLA_STAGE_LABELS[stage]}
				{#if !enabled[stage]}
					<span class="stage-off">(desabilitada)</span>
				{/if}
			</span>

			<div class="chips">
				{#each triggersFor(stage) as entry (entry.index)}
					{@const valueClass =
						entry.trigger.thresholdPercent === 70
							? 'v70'
							: entry.trigger.thresholdPercent === 90
								? 'v90'
								: entry.trigger.thresholdPercent === 100
									? 'v100'
									: 'default'}
					<div class={`chip ${valueClass}`}>
						<input
							class="num"
							type="number"
							min="1"
							max="100"
							step="1"
							value={entry.trigger.thresholdPercent}
							disabled={disabled || !enabled[stage]}
							oninput={(event) => updateThreshold(entry.index, Number(event.currentTarget.value))}
							aria-label={`Limiar da etapa ${SLA_STAGE_LABELS[stage]}`}
						/>
						<span class="percent" aria-hidden="true">%</span>
						<button
							type="button"
							class="remove"
							disabled={disabled || !enabled[stage]}
							onclick={() => removeTrigger(entry.index)}
							aria-label={`Remover limiar da etapa ${SLA_STAGE_LABELS[stage]}`}
						>
							×
						</button>
					</div>
				{/each}
			</div>

			<Button
				variant="outline-neutral"
				onclick={() => addTrigger(stage)}
				disabled={disabled || !enabled[stage]}
			>
				Adicionar limiar
			</Button>
		</div>
	{/each}
</div>

<style>
	.alert-editor {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
	}

	.notice {
		margin: 0;
		font: var(--paragrafo);
		font-size: 12px;
		line-height: 1.5;
		color: var(--gray);
	}

	.stage-row {
		display: grid;
		grid-template-columns: minmax(130px, 1fr) minmax(0, 2fr) auto;
		align-items: center;
		gap: var(--spacing-sm) var(--spacing-md);
		min-width: 0;
	}

	.stage-name {
		display: inline-flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: var(--spacing-xs);
		min-width: 0;
		font: var(--label);
		color: var(--text-color-primary);
	}

	.stage-off {
		font-size: 12px;
		font-weight: 400;
		color: var(--gray);
	}

	.chips {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--spacing-xs);
		min-width: 0;
	}

	.chip {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		max-width: 100%;
		padding: 4px 6px;
		border-radius: var(--radius-sm);
	}

	.chip.v70 {
		color: var(--status-warning);
		background: var(--status-warning-bg);
	}

	.chip.v90 {
		color: #d97706;
		background: color-mix(in srgb, #d97706 12%, transparent);
	}

	.chip.v100 {
		color: var(--status-error);
		background: var(--status-error-bg);
	}

	.chip.default {
		color: var(--status-neutral);
		background: var(--status-neutral-bg);
	}

	.num {
		box-sizing: border-box;
		width: 56px;
		min-width: 0;
		padding: 2px 4px;
		border: none;
		border-radius: var(--radius-xs);
		background: transparent;
		color: inherit;
		font: var(--paragrafo);
		font-size: 14px;
		font-weight: 600;
	}

	.num:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 1px;
	}

	.num:disabled {
		color: inherit;
		cursor: not-allowed;
		opacity: 0.6;
	}

	.percent {
		font-size: 12px;
		opacity: 0.8;
	}

	.remove {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 18px;
		height: 18px;
		padding: 0;
		border: none;
		border-radius: var(--radius-xs);
		background: transparent;
		color: inherit;
		font-size: 16px;
		line-height: 1;
		cursor: pointer;
	}

	.remove:hover:not(:disabled) {
		opacity: 0.7;
	}

	.remove:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 1px;
	}

	.remove:disabled {
		cursor: not-allowed;
		opacity: 0.5;
	}

	@media (max-width: 640px) {
		.stage-row {
			grid-template-columns: 1fr;
		}
	}
</style>
