<script lang="ts">
	import { untrack } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import Input from '$lib/components/Input.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import Textarea from '$lib/components/Textarea.svelte';
	import {
		MAPPING_APPOINTMENT_REASON_MAXLENGTH,
		type MappingAppointment
	} from '$lib/types/mapping';
	import { formatDateTime } from '$lib/utils/dates';
	import { isFutureOrToday, isRequired, isValidDate } from '$lib/utils/validations';
	import { nowLocalMinute, toDatetimeLocalValue } from './mapping-validation';

	interface Props {
		appointment: MappingAppointment;
		busy?: boolean;
		serverError?: string | null;
		onclose: () => void;
		onConfirm: (scheduledFor: string, reason: string) => void;
	}

	let { appointment, busy = false, serverError = null, onclose, onConfirm }: Props = $props();

	let scheduledFor = $state(toDatetimeLocalValue(untrack(() => appointment.scheduledFor)));
	let reason = $state('');
	let dateError = $state<string | null>(null);
	const min = nowLocalMinute();

	function handleSubmit(event: SubmitEvent): void {
		event.preventDefault();
		if (!isRequired(scheduledFor)) {
			dateError = 'Informe a nova data e o horário da reunião.';
			return;
		}
		if (!isValidDate(scheduledFor)) {
			dateError = 'Informe uma data e um horário válidos.';
			return;
		}
		if (!isFutureOrToday(scheduledFor, min)) {
			dateError = 'Informe uma data e um horário futuros.';
			return;
		}
		dateError = null;
		onConfirm(scheduledFor, reason.trim());
	}
</script>

<Modal title="Reagendar reunião" {onclose}>
	<form class="reschedule-form" onsubmit={handleSubmit}>
		<p class="reschedule-description">
			Reunião atual: <strong>{formatDateTime(appointment.scheduledFor)}</strong>. Os demais dados do
			agendamento serão mantidos.
		</p>

		<Input
			label="Nova data e horário"
			type="datetime-local"
			required
			icon="calendarMonth"
			{min}
			error={dateError ?? ''}
			bind:value={scheduledFor}
			oninput={() => (dateError = null)}
		/>

		<Textarea
			label="Motivo do reagendamento (opcional)"
			placeholder="Informe o motivo, se necessário"
			rows={3}
			maxlength={MAPPING_APPOINTMENT_REASON_MAXLENGTH}
			bind:value={reason}
		/>

		{#if serverError}
			<p class="server-error" role="alert">{serverError}</p>
		{/if}

		<div class="reschedule-actions">
			<Button variant="outline-neutral" disabled={busy} onclick={onclose}>Voltar</Button>
			<Button type="submit" variant="primary" loading={busy}>Confirmar reagendamento</Button>
		</div>
	</form>
</Modal>

<style>
	.reschedule-form {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
	}

	.reschedule-description {
		margin: 0;
		font-family: var(--font-inter);
		font-size: 14px;
		line-height: 1.5;
		color: var(--gray);
	}

	.reschedule-description strong {
		color: var(--black);
	}

	.server-error {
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

	.reschedule-actions {
		display: flex;
		gap: var(--spacing-sm);
		justify-content: flex-end;
		flex-wrap: wrap;
	}
</style>
