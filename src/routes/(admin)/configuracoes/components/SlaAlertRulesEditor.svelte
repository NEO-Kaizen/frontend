<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import {
		SLA_CONSUMPTION_TRIGGER_DEFAULT_THRESHOLDS,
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
	<p class="notice">
		70% indicador visual de atenção; 90% notificação ao responsável pelo ciclo; 100% responsável e
		Administradores e marcação do vencimento. Cada limiar dispara no máximo uma vez por ciclo, sem
		escalonamento automático.
	</p>

	{#each SLA_STAGES as stage (stage)}
		<div class="stage-row">
			<div class="stage-header">
				<span class="stage-name">{SLA_STAGE_LABELS[stage]}</span>
				{#if !enabled[stage]}
					<span class="stage-off">Etapa desabilitada</span>
				{/if}
			</div>

			<div class="rules">
				{#each triggersFor(stage) as entry (entry.index)}
					<label class="rule">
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
						<span aria-hidden="true">%</span>
						<button
							type="button"
							class="remove"
							disabled={disabled || !enabled[stage]}
							onclick={() => removeTrigger(entry.index)}
							aria-label={`Remover limiar da etapa ${SLA_STAGE_LABELS[stage]}`}
						>
							×
						</button>
					</label>
				{/each}

				<Button
					variant="outline-neutral"
					onclick={() => addTrigger(stage)}
					disabled={disabled || !enabled[stage]}
				>
					Adicionar limiar
				</Button>
			</div>
		</div>
	{/each}
</div>

<style>
	.alert-editor {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
	}
	.notice {
		margin: 0;
		font-size: 12px;
		color: var(--gray);
		line-height: 1.5;
	}
	.stage-row {
		display: grid;
		grid-template-columns: 200px minmax(0, 1fr);
		gap: var(--spacing-md);
		align-items: center;
		padding: var(--spacing-sm) 0;
		border-bottom: 1px solid var(--white-gray);
	}
	.stage-header {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.stage-name {
		font: var(--label);
		color: var(--text-color-primary);
	}
	.stage-off {
		font-size: 12px;
		color: var(--gray);
	}
	.rules {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--spacing-sm);
	}
	.rule {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: 14px;
		color: var(--text-color-primary);
	}
	.num {
		width: 76px;
		box-sizing: border-box;
		padding: 8px 10px;
		border: var(--border-default);
		border-radius: var(--radius-sm);
		font: var(--paragrafo);
		color: var(--text-color-primary);
		background: var(--white);
	}
	.num:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}
	.num:disabled {
		background: var(--white-gray);
		color: var(--gray);
		cursor: not-allowed;
	}
	.remove {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 24px;
		height: 24px;
		border: none;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--status-red);
		font-size: 18px;
		line-height: 1;
		cursor: pointer;
	}
	.remove:disabled {
		color: var(--gray);
		cursor: not-allowed;
	}
	@media (max-width: 640px) {
		.stage-row {
			grid-template-columns: 1fr;
		}
	}
</style>
