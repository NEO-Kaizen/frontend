<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import Textarea from '$lib/components/Textarea.svelte';
	import {
		MAPPING_APPOINTMENT_REASON_MAXLENGTH,
		type MappingAppointment
	} from '$lib/types/mapping';
	import { formatDateTime } from '$lib/utils/dates';

	interface Props {
		appointment: MappingAppointment;
		busy?: boolean;
		serverError?: string | null;
		onclose: () => void;
		onConfirm: (reason: string) => void;
	}

	let { appointment, busy = false, serverError = null, onclose, onConfirm }: Props = $props();

	let reason = $state('');
	let formError = $state<string | null>(null);

	function handleSubmit(event: SubmitEvent): void {
		event.preventDefault();
		const trimmed = reason.trim();
		if (!trimmed) {
			formError = 'Informe o motivo do cancelamento.';
			return;
		}
		formError = null;
		onConfirm(trimmed);
	}
</script>

<Modal title="Cancelar agendamento" {onclose}>
	<form class="cancel-form" onsubmit={handleSubmit}>
		<p class="cancel-description">
			A reunião de <strong>{formatDateTime(appointment.scheduledFor)}</strong> será cancelada. O status
			da solicitação não será alterado.
		</p>

		<Textarea
			label="Motivo do cancelamento"
			placeholder="Informe o motivo do cancelamento"
			required
			rows={4}
			maxlength={MAPPING_APPOINTMENT_REASON_MAXLENGTH}
			error={formError ?? ''}
			bind:value={reason}
			oninput={() => (formError = null)}
		/>

		{#if serverError}
			<p class="server-error" role="alert">{serverError}</p>
		{/if}

		<div class="cancel-actions">
			<Button variant="outline-neutral" disabled={busy} onclick={onclose}>Voltar</Button>
			<Button type="submit" variant="primary" loading={busy}>Cancelar agendamento</Button>
		</div>
	</form>
</Modal>

<style>
	.cancel-form {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
	}

	.cancel-description {
		margin: 0;
		font-family: var(--font-inter);
		font-size: 14px;
		line-height: 1.5;
		color: var(--gray);
	}

	.cancel-description strong {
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

	.cancel-actions {
		display: flex;
		gap: var(--spacing-sm);
		justify-content: flex-end;
		flex-wrap: wrap;
	}
</style>
