<script lang="ts">
	import { getSlaStageLabel } from '$lib/constants/sla-report';
	import type { SlaReportStageRow } from '$lib/types/sla-report';
	import { formatOptionalDuration } from '$lib/utils/durations';
	import ReportTable from './ReportTable.svelte';
	import SectionEmptyState from './SectionEmptyState.svelte';

	interface Props {
		stages: SlaReportStageRow[];
	}

	let { stages }: Props = $props();

	// Seção vazia: nenhuma solicitação criada no período saiu de uma etapa.
	const isEmpty = $derived(stages.every((stage) => stage.timeStats.completedCount === 0));
</script>

{#if isEmpty}
	<SectionEmptyState message="Nenhuma solicitação criada no período saiu de uma etapa ainda." />
{:else}
	<ReportTable caption="Tempo por etapa das solicitações criadas no período">
		<thead>
			<tr>
				<th scope="col">Etapa</th>
				<th scope="col" class="numeric">Concluídas</th>
				<th scope="col" class="numeric">Tempo médio</th>
			</tr>
		</thead>
		<tbody>
			{#each stages as stage (`${stage.stageId}-${stage.nextStageId}`)}
				<tr>
					<th scope="row">{getSlaStageLabel(stage)}</th>
					<td class="numeric">{stage.timeStats.completedCount}</td>
					<td class="numeric">{formatOptionalDuration(stage.timeStats.averageMs)}</td>
				</tr>
			{/each}
		</tbody>
	</ReportTable>
{/if}
