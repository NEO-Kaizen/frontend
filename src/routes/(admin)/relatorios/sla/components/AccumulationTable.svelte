<script lang="ts">
	import { getSlaStageLabel } from '$lib/constants/sla-report';
	import type { SlaReportStageRow } from '$lib/types/sla-report';
	import { formatOptionalDuration } from '$lib/utils/durations';
	import OldestRequests from './OldestRequests.svelte';
	import ReportTable from './ReportTable.svelte';

	interface Props {
		stages: SlaReportStageRow[];
		canOpenRequest: boolean;
		onShowAll: (stage: SlaReportStageRow) => void;
	}

	let { stages, canOpenRequest, onShowAll }: Props = $props();

	// Destaque do gargalo: a etapa com mais solicitações paradas agora.
	// Sem destaque quando nada está em andamento.
	const largestCount = $derived(Math.max(0, ...stages.map((stage) => stage.current.count)));
</script>

<ReportTable caption="Solicitações em andamento por etapa (situação atual)">
	<thead>
		<tr>
			<th scope="col">Etapa</th>
			<th scope="col" class="numeric">Em andamento</th>
			<th scope="col" class="numeric">Tempo médio parado</th>
			<th scope="col">Mais antigas</th>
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
				<td class="numeric">{stage.current.count}</td>
				<td class="numeric">{formatOptionalDuration(stage.current.averageAgeMs)}</td>
				<td>
					<OldestRequests
						requests={stage.current.oldest}
						total={stage.current.count}
						rowLabel={getSlaStageLabel(stage)}
						{canOpenRequest}
						showStatus={stage.stageKey === 'assignment'}
						onShowAll={() => onShowAll(stage)}
					/>
				</td>
			</tr>
		{/each}
	</tbody>
</ReportTable>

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
