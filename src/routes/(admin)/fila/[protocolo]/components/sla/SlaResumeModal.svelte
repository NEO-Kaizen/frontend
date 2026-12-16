<script lang="ts">
	import { onMount } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import Textarea from '$lib/components/Textarea.svelte';
	import { buildSlaResumePayload, validateSlaResumeNote } from '$lib/services/sla.service';
	import { SLA_RESUME_NOTE_MAX_LENGTH, type ResumeSlaPayload } from '$lib/types/sla';

	interface Props {
		busy?: boolean;
		serverError?: string | null;
		onclose: () => void;
		onSubmit: (payload: ResumeSlaPayload) => void;
	}

	let { busy = false, serverError = null, onclose, onSubmit }: Props = $props();

	let note = $state('');
	let noteError = $state<string | null>(null);
	let formRoot = $state<HTMLElement | null>(null);

	function handleClose(): void {
		if (busy) return;
		onclose();
	}

	function handleSubmit(event: SubmitEvent): void {
		event.preventDefault();
		if (busy) return;

		noteError = validateSlaResumeNote(note);
		if (noteError) return;

		onSubmit(buildSlaResumePayload(note));
	}

	onMount(() => {
		formRoot?.querySelector<HTMLElement>('textarea')?.focus();
	});
</script>

<Modal title="Retomar SLA" {onclose}>
	<form class="sla-resume-form" bind:this={formRoot} onsubmit={handleSubmit}>
		<p class="form-description">
			Confirme que a dependência que justificava a pausa foi resolvida. O status da solicitação não
			será alterado.
		</p>

		<Textarea
			label="Nota de retomada (opcional)"
			placeholder="Registre como a dependência foi resolvida"
			bind:value={note}
			maxlength={SLA_RESUME_NOTE_MAX_LENGTH}
			rows={4}
			disabled={busy}
			error={noteError ?? ''}
			oninput={() => (noteError = null)}
		/>

		{#if serverError}
			<p class="submit-error" role="alert">{serverError}</p>
		{/if}

		<div class="actions">
			<Button variant="outline-neutral" disabled={busy} onclick={handleClose}>Cancelar</Button>
			<Button type="submit" variant="primary" loading={busy}>Confirmar retomada</Button>
		</div>
	</form>
</Modal>

<style>
	.sla-resume-form {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
	}

	.form-description {
		margin: 0;
		font-family: var(--font-inter);
		font-size: 14px;
		line-height: 1.5;
		color: var(--gray);
	}

	.submit-error {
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

	.actions {
		display: flex;
		gap: var(--spacing-sm);
		justify-content: flex-end;
		flex-wrap: wrap;
	}
</style>
