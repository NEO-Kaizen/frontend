<script lang="ts">
	import {
		MAPPING_APPOINTMENT_STATUS_LABELS,
		type MappingAppointmentStatus
	} from '$lib/types/mapping';

	interface Props {
		status: MappingAppointmentStatus;
	}

	let { status }: Props = $props();
</script>

<span class="status-badge status-{status.toLowerCase()}">
	{MAPPING_APPOINTMENT_STATUS_LABELS[status]}
</span>

<style>
	.status-badge {
		display: inline-flex;
		align-items: center;
		padding: 3px 10px;
		border-radius: 999px;
		border: 1px solid transparent;
		font-family: var(--font-inter);
		font-size: 12px;
		font-weight: 600;
		line-height: 1.5;
		white-space: nowrap;
	}

	.status-scheduled {
		background: var(--status-blue-bg);
		border-color: var(--status-blue);
		color: var(--status-blue);
	}

	.status-confirmed {
		background: var(--status-green-bg);
		border-color: var(--status-green);
		color: var(--status-green);
	}

	.status-cancelled {
		background: var(--status-red-bg);
		border-color: var(--status-red);
		color: var(--status-red);
	}

	.status-rescheduled {
		background: var(--status-yellow-bg, #fef3c7);
		border-color: var(--status-yellow, #d97706);
		color: var(--black);
	}
</style>
