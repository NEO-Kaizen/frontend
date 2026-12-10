<script lang="ts">
	import { getSlaStageLabel } from '$lib/constants/sla-report';
	import type { SlaReportStageRow } from '$lib/types/sla-report';
	import { formatOptionalDuration } from '$lib/utils/durations';
	import ReportTable from './ReportTable.svelte';

	interface Props {
		stages: SlaReportStageRow[];
	}

	let { stages }: Props = $props();
</script>

<ReportTable caption="Tempo por etapa das solicitações criadas no período">
	<thead>
		<tr>
			<th scope="col">Etapa</th>
			<th scope="col" class="numeric">Concluídas</th>
			<th scope="col" class="numeric">Tempo médio</th>
			<th scope="col" class="numeric">90% em até</th>
		</tr>
	</thead>
	<tbody>
		{#each stages as stage (`${stage.stageId}-${stage.nextStageId}`)}
			<tr>
				<th scope="row">{getSlaStageLabel(stage)}</th>
				<td class="numeric">{stage.timeStats.completedCount}</td>
				<td class="numeric">{formatOptionalDuration(stage.timeStats.averageMs)}</td>
				<td class="numeric">{formatOptionalDuration(stage.timeStats.p90Ms)}</td>
			</tr>
		{/each}
	</tbody>
</ReportTable>
