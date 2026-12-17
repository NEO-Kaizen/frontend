<script lang="ts">
	import {
		MAPPING_APPOINTMENT_ACTION_LABELS,
		MAPPING_DURATION_OPTIONS,
		isActiveAppointment,
		type MappingAppointment,
		type MappingAppointmentHistoryEntry
	} from '$lib/types/mapping';
	import { formatDateTime } from '$lib/utils/dates';
	import AppointmentStatusBadge from './AppointmentStatusBadge.svelte';
	import { modalityLabel } from './mapping-validation';

	interface Props {
		appointments: MappingAppointment[];
		history: MappingAppointmentHistoryEntry[];
	}

	let { appointments, history }: Props = $props();

	let previousAppointments = $derived(
		appointments.filter((appointment) => !isActiveAppointment(appointment))
	);

	function durationLabel(durationMinutes: number): string {
		return (
			MAPPING_DURATION_OPTIONS.find((option) => option.value === String(durationMinutes))?.label ??
			`${durationMinutes} minutos`
		);
	}
</script>

<div class="appointment-history">
	{#if previousAppointments.length === 0 && history.length === 0}
		<p class="history-empty">Nenhum agendamento registrado até o momento.</p>
	{/if}

	{#if previousAppointments.length > 0}
		<div class="history-block">
			<h3>Agendamentos anteriores</h3>
			<ul class="appointment-list">
				{#each previousAppointments as appointment (appointment.id)}
					<li class="appointment-item">
						<div class="appointment-item-header">
							<span class="appointment-date">{formatDateTime(appointment.scheduledFor)}</span>
							<AppointmentStatusBadge status={appointment.status} />
						</div>
						<p class="appointment-meta">
							{modalityLabel(appointment.modality)} · {durationLabel(appointment.durationMinutes)}
						</p>
						{#if appointment.cancellationReason}
							<p class="appointment-reason">
								<strong>Motivo do cancelamento:</strong>
								{appointment.cancellationReason}
							</p>
						{/if}
						{#if appointment.rescheduleReason}
							<p class="appointment-reason">
								<strong>Motivo do reagendamento:</strong>
								{appointment.rescheduleReason}
							</p>
						{/if}
					</li>
				{/each}
			</ul>
		</div>
	{/if}

	{#if history.length > 0}
		<div class="history-block">
			<h3>Histórico de ações</h3>
			<ol class="timeline">
				{#each history as entry (entry.id)}
					<li class="timeline-item">
						<span class="timeline-dot" aria-hidden="true"></span>
						<div class="timeline-content">
							<div class="timeline-header">
								<strong>{MAPPING_APPOINTMENT_ACTION_LABELS[entry.action]}</strong>
								<span class="timeline-date">{formatDateTime(entry.occurredAt)}</span>
							</div>
							<p class="timeline-meta">
								{entry.actor?.name ?? 'Sistema'}
								{#if entry.scheduledFor}
									· Reunião em {formatDateTime(entry.scheduledFor)}
								{/if}
							</p>
							{#if entry.reason}
								<p class="timeline-reason">{entry.reason}</p>
							{/if}
						</div>
					</li>
				{/each}
			</ol>
		</div>
	{/if}
</div>

<style>
	.appointment-history {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-lg);
	}

	.history-empty {
		margin: 0;
		font-family: var(--font-inter);
		font-size: 14px;
		color: var(--gray);
	}

	.history-block h3 {
		margin: 0 0 var(--spacing-sm) 0;
		font-family: var(--font-inter);
		font-size: 13px;
		font-weight: 700;
		color: var(--black);
	}

	.appointment-list,
	.timeline {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
	}

	.appointment-item {
		padding: var(--spacing-md);
		background: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-sm);
	}

	.appointment-item-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--spacing-sm);
		flex-wrap: wrap;
	}

	.appointment-date {
		font-family: var(--font-inter);
		font-size: 14px;
		font-weight: 600;
		color: var(--black);
	}

	.appointment-meta,
	.appointment-reason {
		margin: 6px 0 0 0;
		font-family: var(--font-inter);
		font-size: 13px;
		line-height: 1.5;
		color: var(--gray);
		overflow-wrap: anywhere;
	}

	.appointment-reason strong {
		color: var(--black);
	}

	.timeline {
		position: relative;
		gap: var(--spacing-md);
	}

	.timeline-item {
		position: relative;
		display: flex;
		gap: var(--spacing-sm);
	}

	.timeline-dot {
		width: 10px;
		height: 10px;
		margin-top: 5px;
		border-radius: 50%;
		background: var(--secondary-color);
		flex-shrink: 0;
	}

	.timeline-content {
		min-width: 0;
		flex: 1;
	}

	.timeline-header {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--spacing-sm);
		flex-wrap: wrap;
		font-family: var(--font-inter);
		font-size: 13px;
		color: var(--black);
	}

	.timeline-date {
		font-size: 12px;
		color: var(--gray);
	}

	.timeline-meta,
	.timeline-reason {
		margin: 2px 0 0 0;
		font-family: var(--font-inter);
		font-size: 13px;
		line-height: 1.5;
		color: var(--gray);
		overflow-wrap: anywhere;
	}

	.timeline-reason {
		padding: 6px 10px;
		margin-top: 6px;
		border-radius: var(--radius-sm);
		background: var(--background-color);
		border: 1px solid var(--white-gray);
		color: var(--black);
	}
</style>
