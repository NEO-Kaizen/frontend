<script lang="ts">
	import { onMount, tick } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import Input from '$lib/components/Input.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import Select from '$lib/components/Select.svelte';
	import Textarea from '$lib/components/Textarea.svelte';
	import { buildSlaPausePayload, validateSlaPauseDraft } from '$lib/services/sla.service';
	import {
		emptySlaPauseDraft,
		SLA_DEPENDENCY_MAX_LENGTH,
		SLA_EXTERNAL_PROTOCOL_MAX_LENGTH,
		SLA_JUSTIFICATION_MAX_LENGTH,
		SLA_PAUSE_REASON_OPTIONS,
		SLA_SUPPLIER_MAX_LENGTH,
		type PauseSlaPayload
	} from '$lib/types/sla';

	interface Props {
		busy?: boolean;
		serverError?: string | null;
		onclose: () => void;
		onSubmit: (payload: PauseSlaPayload) => void;
	}

	let { busy = false, serverError = null, onclose, onSubmit }: Props = $props();

	let draft = $state(emptySlaPauseDraft());
	let errors = $state<Record<string, string>>({});
	let formRoot = $state<HTMLElement | null>(null);

	const showSupplier = $derived(draft.reason === 'third_party');

	function clearError(field: string): void {
		delete errors[field];
	}

	function handleReasonChange(): void {
		clearError('reason');
		if (draft.reason !== 'third_party') clearError('supplierName');
	}

	function focusFirstInvalid(): void {
		const target = formRoot?.querySelector<HTMLElement>('[aria-invalid="true"]');
		target?.focus();
	}

	function handleClose(): void {
		if (busy) return;
		onclose();
	}

	function handleSubmit(event: SubmitEvent): void {
		event.preventDefault();
		if (busy) return;

		const validation = validateSlaPauseDraft(draft);
		errors = validation;
		if (Object.keys(validation).length > 0) {
			tick().then(focusFirstInvalid);
			return;
		}

		onSubmit(buildSlaPausePayload(draft));
	}

	onMount(() => {
		formRoot?.querySelector<HTMLElement>('select')?.focus();
	});
</script>

<Modal title="Pausar SLA" size="lg" {onclose}>
	<form class="sla-pause-form" bind:this={formRoot} onsubmit={handleSubmit} novalidate>
		<p class="form-description">
			Registre a dependência que justifica a pausa. O status da solicitação não será alterado.
		</p>

		<Select
			label="Motivo da pausa"
			placeholder="Selecione o motivo"
			options={SLA_PAUSE_REASON_OPTIONS}
			bind:value={draft.reason}
			required
			disabled={busy}
			error={errors['reason'] ?? ''}
			onchange={handleReasonChange}
		/>

		<Textarea
			label="Justificativa"
			placeholder="Explique por que o prazo deve ser pausado"
			bind:value={draft.justification}
			maxlength={SLA_JUSTIFICATION_MAX_LENGTH}
			rows={4}
			required
			disabled={busy}
			error={errors['justification'] ?? ''}
			oninput={() => clearError('justification')}
		/>

		<Textarea
			label="Descrição da dependência"
			placeholder="Descreva o que precisa ser resolvido para retomar o SLA"
			bind:value={draft.dependencyDescription}
			maxlength={SLA_DEPENDENCY_MAX_LENGTH}
			rows={4}
			required
			disabled={busy}
			error={errors['dependencyDescription'] ?? ''}
			oninput={() => clearError('dependencyDescription')}
		/>

		{#if showSupplier}
			<Input
				label="Fornecedor ou terceiro"
				placeholder="Informe o fornecedor ou terceiro envolvido"
				bind:value={draft.supplierName}
				maxlength={SLA_SUPPLIER_MAX_LENGTH}
				required
				disabled={busy}
				error={errors['supplierName'] ?? ''}
				oninput={() => clearError('supplierName')}
			/>
		{/if}

		<Input
			label="Protocolo externo (opcional)"
			placeholder="Ex.: chamado no sistema do fornecedor"
			bind:value={draft.externalProtocol}
			maxlength={SLA_EXTERNAL_PROTOCOL_MAX_LENGTH}
			disabled={busy}
			error={errors['externalProtocol'] ?? ''}
			oninput={() => clearError('externalProtocol')}
		/>

		{#if serverError}
			<p class="submit-error" role="alert">{serverError}</p>
		{/if}

		<div class="actions">
			<Button variant="outline-neutral" disabled={busy} onclick={handleClose}>Cancelar</Button>
			<Button type="submit" variant="primary" loading={busy}>Confirmar pausa</Button>
		</div>
	</form>
</Modal>

<style>
	.sla-pause-form {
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
