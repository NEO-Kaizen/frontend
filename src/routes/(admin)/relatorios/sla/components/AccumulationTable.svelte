<script lang="ts">
	import { getSlaStageLabel } from '$lib/constants/sla-report';
	import type { SlaReportStageRow } from '$lib/types/sla-report';
	import { formatOptionalDuration } from '$lib/utils/durations';
	import CurrentCountButton from './CurrentCountButton.svelte';
	import ReportTable from './ReportTable.svelte';
	import SectionEmptyState from './SectionEmptyState.svelte';

	interface Props {
		stages: SlaReportStageRow[];
		onShowAll: (stage: SlaReportStageRow) => void;
	}

	let { stages, onShowAll }: Props = $props();

	// Destaque do gargalo: a etapa com mais solicitações paradas agora.
	// Sem destaque quando nada está em andamento.
	const largestCount = $derived(Math.max(0, ...stages.map((stage) => stage.current.count)));

	// Seção vazia: nenhuma solicitação parada em etapa agora.
	const isEmpty = $derived(stages.every((stage) => stage.current.count === 0));
</script>

{#if isEmpty}
	<SectionEmptyState message="Nenhuma solicitação em andamento nas etapas agora." />
{:else}
	<ReportTable caption="Solicitações em andamento por etapa (situação atual)">
		<thead>
			<tr>
				<th scope="col">Etapa</th>
				<th scope="col" class="numeric">Em andamento</th>
				<th scope="col" class="numeric">Tempo médio parado</th>
			</tr>
		</thead>
		<tbody>
			{#each stages as stage (`${stage.stageId}-${stage.nextStageId}`)}
				{@const isLargest = largestCount > 0 && stage.current.count === largestCount}
				<tr class={{ largest: isLargest }}>
					<th scope="row">
						{getSlaStageLabel(stage)}
						{#if isLargest}
							<span class="badge">Maior acúmulo</span>
						{/if}
					</th>
					<td class="numeric">
						<CurrentCountButton
							count={stage.current.count}
							rowLabel={getSlaStageLabel(stage)}
							onclick={() => onShowAll(stage)}
						/>
					</td>
					<td class="numeric">{formatOptionalDuration(stage.current.averageAgeMs)}</td>
				</tr>
			{/each}
		</tbody>
	</ReportTable>
{/if}

<style>
	/* Fundo + faixa lateral: o destaque não depende só da cor (o fundo do
		tema claro é bem sutil) e o selo dá o texto para leitores de tela. */
	.largest {
		background: var(--status-yellow-bg);
	}

	.largest th {
		box-shadow: inset 4px 0 0 var(--status-yellow);
	}

	.badge {
		display: inline-block;
		margin-left: 6px;
		padding: 2px 8px;
		border-radius: 999px;
		background: var(--white);
		color: var(--status-yellow);
		font-size: 12px;
		font-weight: 600;
		white-space: nowrap;
	}
</style>
