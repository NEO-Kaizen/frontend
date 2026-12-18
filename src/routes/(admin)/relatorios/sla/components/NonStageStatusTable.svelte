<script lang="ts">
	import { SLA_NON_STAGE_MODE_LABELS } from '$lib/constants/sla-report';
	import type { SlaReportStatusRow } from '$lib/types/sla-report';
	import { formatOptionalDuration } from '$lib/utils/durations';
	import CurrentCountButton from './CurrentCountButton.svelte';
	import ReportTable from './ReportTable.svelte';
	import SectionEmptyState from './SectionEmptyState.svelte';

	interface Props {
		statuses: SlaReportStatusRow[];
		onShowAll: (status: SlaReportStatusRow) => void;
	}

	let { statuses, onShowAll }: Props = $props();

	// Seção vazia: ninguém passou nem está agora em pausa, espera ou decisão.
	const isEmpty = $derived(
		statuses.every((status) => status.timeStats.completedCount === 0 && status.current.count === 0)
	);
</script>

{#if isEmpty}
	<SectionEmptyState message="Nenhuma solicitação passou por pausas, esperas ou decisões." />
{:else}
	<ReportTable caption="Tempo em pausas, esperas e decisões">
		<thead>
			<tr>
				<th scope="col">Status</th>
				<th scope="col">Tipo</th>
				<th scope="col" class="numeric">Concluídas</th>
				<th scope="col" class="numeric">Tempo médio</th>
				<th scope="col" class="numeric">Agora</th>
			</tr>
		</thead>
		<tbody>
			{#each statuses as status (status.statusId)}
				<tr>
					<th scope="row">{status.statusName}</th>
					<td>{SLA_NON_STAGE_MODE_LABELS[status.slaMode]}</td>
					<td class="numeric">{status.timeStats.completedCount}</td>
					<td class="numeric">{formatOptionalDuration(status.timeStats.averageMs)}</td>
					<td class="numeric">
						<CurrentCountButton
							count={status.current.count}
							rowLabel={status.statusName}
							onclick={() => onShowAll(status)}
						/>
					</td>
				</tr>
			{/each}
		</tbody>
	</ReportTable>
{/if}
