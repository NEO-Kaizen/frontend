<script lang="ts">
	import { SLA_NON_STAGE_MODE_LABELS } from '$lib/constants/sla-report';
	import type { SlaReportStatusRow } from '$lib/types/sla-report';
	import { formatOptionalDuration } from '$lib/utils/durations';
	import OldestRequests from './OldestRequests.svelte';
	import ReportTable from './ReportTable.svelte';

	interface Props {
		statuses: SlaReportStatusRow[];
		canOpenRequest: boolean;
		onShowAll: (status: SlaReportStatusRow) => void;
	}

	let { statuses, canOpenRequest, onShowAll }: Props = $props();
</script>

<ReportTable caption="Tempo em pausas, esperas e decisões">
	<thead>
		<tr>
			<th scope="col">Status</th>
			<th scope="col">Tipo</th>
			<th scope="col" class="numeric">Concluídas</th>
			<th scope="col" class="numeric">Tempo médio</th>
			<th scope="col" class="numeric">90% em até</th>
			<th scope="col" class="numeric">Agora</th>
			<th scope="col">Mais antigas</th>
		</tr>
	</thead>
	<tbody>
		{#each statuses as status (status.statusId)}
			<tr>
				<th scope="row">{status.statusName}</th>
				<td>{SLA_NON_STAGE_MODE_LABELS[status.slaMode]}</td>
				<td class="numeric">{status.timeStats.completedCount}</td>
				<td class="numeric">{formatOptionalDuration(status.timeStats.averageMs)}</td>
				<td class="numeric">{formatOptionalDuration(status.timeStats.p90Ms)}</td>
				<td class="numeric">{status.current.count}</td>
				<td>
					<OldestRequests
						requests={status.current.oldest}
						total={status.current.count}
						rowLabel={status.statusName}
						{canOpenRequest}
						onShowAll={() => onShowAll(status)}
					/>
				</td>
			</tr>
		{/each}
	</tbody>
</ReportTable>
