<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { MAPPING_DURATION_OPTIONS, type MappingAppointment } from '$lib/types/mapping';
	import { formatDateTime } from '$lib/utils/dates';
	import Field from '../solicitation-info/Field.svelte';
	import AppointmentStatusBadge from './AppointmentStatusBadge.svelte';
	import { modalityLabel } from './mapping-validation';

	interface Props {
		appointment: MappingAppointment;
		canEdit: boolean;
		busy?: boolean;
		error?: string | null;
		onConfirm: () => void;
		onCancel: () => void;
		onReschedule: () => void;
	}

	let {
		appointment,
		canEdit,
		busy = false,
		error = null,
		onConfirm,
		onCancel,
		onReschedule
	}: Props = $props();

	let durationDisplay = $derived(
		MAPPING_DURATION_OPTIONS.find((option) => option.value === String(appointment.durationMinutes))
			?.label ?? `${appointment.durationMinutes} minutos`
	);
	let participantsDisplay = $derived(
		appointment.participants.length > 0
			? appointment.participants.map((participant) => participant.name).join(', ')
			: '---'
	);
</script>

<div class="appointment-card">
	<header class="appointment-header">
		<div>
			<h3>Reunião de mapeamento</h3>
			<p class="appointment-subtitle">
				{#if appointment.status === 'CONFIRMED'}
					Confirmada em {formatDateTime(appointment.confirmedAt)}
				{:else}
					Aguardando confirmação
				{/if}
			</p>
		</div>
		<AppointmentStatusBadge status={appointment.status} />
	</header>

	<div class="appointment-grid">
		<Field label="Data e horário" value={formatDateTime(appointment.scheduledFor)} />
		<Field label="Duração prevista" value={durationDisplay} />
		<Field label="Modalidade" value={modalityLabel(appointment.modality)} />
		<Field
			label={appointment.modality === 'REMOTE' ? 'Link da videoconferência' : 'Sala ou local'}
			value={appointment.modality === 'REMOTE' ? appointment.meetingLink : appointment.location}
		/>
		<Field label="Designado do mapeamento" value={appointment.mappingAssignee?.name ?? null} />
		<Field label="Participantes convocados" value={participantsDisplay} />
	</div>

	{#if appointment.notes}
		<div class="appointment-notes">
			<span class="notes-label">Observações</span>
			<p>{appointment.notes}</p>
		</div>
	{/if}

	{#if error}
		<p class="appointment-error" role="alert">{error}</p>
	{/if}

	{#if canEdit}
		<div class="appointment-actions">
			{#if appointment.status === 'SCHEDULED'}
				<Button variant="primary" disabled={busy} loading={busy} onclick={onConfirm}>
					<Icon iconName="check" iconSize="sm" />
					Confirmar reunião
				</Button>
			{/if}
			<Button variant="outline" disabled={busy} onclick={onReschedule}>
				<Icon iconName="autorenew" iconSize="sm" />
				Reagendar
			</Button>
			<Button variant="outline-neutral" disabled={busy} onclick={onCancel}>
				Cancelar agendamento
			</Button>
		</div>
	{/if}
</div>

<style>
	.appointment-card {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
		padding: var(--spacing-lg);
		background: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-md);
	}

	.appointment-header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--spacing-md);
		flex-wrap: wrap;
	}

	.appointment-header h3 {
		margin: 0;
		font-family: var(--font-inter);
		font-size: 16px;
		font-weight: 700;
		color: var(--black);
	}

	.appointment-subtitle {
		margin: 4px 0 0 0;
		font-family: var(--font-inter);
		font-size: 13px;
		color: var(--gray);
	}

	.appointment-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--spacing-md) var(--spacing-lg);
	}

	.appointment-notes {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.notes-label {
		font-family: var(--font-inter);
		font-size: 11px;
		font-weight: 600;
		color: var(--gray);
		letter-spacing: 0.03em;
	}

	.appointment-notes p {
		margin: 0;
		font-family: var(--font-inter);
		font-size: 14px;
		line-height: 1.5;
		color: var(--black);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.appointment-error {
		margin: 0;
		padding: 10px 14px;
		border-radius: var(--radius-sm);
		background: var(--status-red-bg);
		border: 1px solid var(--status-red);
		color: var(--status-red);
		font-family: var(--font-inter);
		font-size: 13px;
		font-weight: 600;
	}

	.appointment-actions {
		display: flex;
		gap: var(--spacing-sm);
		flex-wrap: wrap;
	}

	@media (max-width: 768px) {
		.appointment-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
