<script lang="ts">
	import AttachmentList from '$lib/components/AttachmentList.svelte';
	import Button from '$lib/components/Button.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { downloadConversationAttachment } from '$lib/services/conversation.service';
	import { toastState } from '$lib/states/toast.svelte';
	import type { AttachmentListItem } from '$lib/types/attachment';
	import {
		ALLOWED_FILE_EXTENSIONS,
		CATEGORY_OPTIONS,
		CRITICALITY_OPTIONS,
		FREQUENCY_OPTIONS,
		IMPACT_OPTIONS,
		MAX_FILE_SIZE,
		REQUEST_TYPE_OPTIONS
	} from '$lib/types/request';
	import { toAttachmentListItem } from '$lib/utils/attachment-item';
	import { buildAttachmentViewUrl } from '$lib/utils/attachment-url';
	import type {
		PublicRequestDetails,
		RequesterAttachment,
		RequesterIdentity,
		RequesterRequestDetails
	} from '$lib/types/requester-tracking';
	import { formatDate, formatDateTime } from '$lib/utils/dates';
	import { triggerBlobDownload } from '$lib/utils/download-file';
	import {
		REQUESTER_ADDITIONAL_CONTACT_MAX_LENGTH,
		REQUESTER_AREA_MAX_LENGTH,
		REQUESTER_DEPARTMENT_MAX_LENGTH,
		REQUESTER_MANAGER_MAX_LENGTH
	} from '$lib/utils/requester-identity-validation';
	import Field from '../../../../(admin)/fila/[protocolo]/components/solicitation-info/Field.svelte';
	import ToggleSection from '../../../../(admin)/fila/[protocolo]/components/solicitation-info/ToggleSection.svelte';
	import YesNoDetailEditor from '../../../../(admin)/fila/[protocolo]/components/solicitation-info/YesNoDetailEditor.svelte';
	import {
		MAX_REQUEST_ATTACHMENTS,
		queueRequesterEditAttachments,
		type RequesterEditDraft
	} from './requester-edit-validation';

	interface Props {
		details: PublicRequestDetails | RequesterRequestDetails;
		mode: 'public' | 'authenticated';
		identity?: RequesterIdentity | null;
		isEditMode?: boolean;
		draft?: RequesterEditDraft | null;
		errors?: Record<string, string>;
		onFieldChange?: (path: string, value: string) => void;
		onFieldBlur?: (path: string) => void;
		onScheduleChange?: (preferences: string[]) => void;
		onAttachmentsChange?: (files: File[], error?: string) => void;
		onAttachmentRemovalChange?: (attachmentIds: string[]) => void;
		onSave?: () => void;
		onCancel?: () => void;
		isSaving?: boolean;
		hasUnsavedChanges?: boolean;
		saveError?: string | null;
	}

	let {
		details,
		mode,
		identity = null,
		isEditMode = false,
		draft = null,
		errors = {},
		onFieldChange,
		onFieldBlur,
		onScheduleChange,
		onAttachmentsChange,
		onAttachmentRemovalChange,
		onSave,
		onCancel,
		isSaving = false,
		hasUnsavedChanges = false,
		saveError = null
	}: Props = $props();

	const editing = $derived(isEditMode && draft !== null);
	let attachmentInput: HTMLInputElement | undefined = $state();

	const removedAttachmentIds = $derived(draft?.removeAttachmentIds ?? []);
	const activeAttachmentCount = $derived(
		isAuthenticated(details)
			? details.attachments.filter((attachment) => !removedAttachmentIds.includes(attachment.id))
					.length
			: 0
	);

	function isAuthenticated(
		value: PublicRequestDetails | RequesterRequestDetails
	): value is RequesterRequestDetails {
		return mode === 'authenticated' && 'operational' in value;
	}

	function formatYesNoDetail(value: false | string | undefined): string {
		if (value === undefined) return '---';
		if (value === false) return 'Não';
		const trimmed = value.trim();
		if (trimmed === '') return 'Sim';
		return `Sim — ${trimmed}`;
	}

	// RF09: o backend devolve `downloadUrl` relativo à API (`/requests/...`); a
	// visualização inline e o prefixo da API ficam em `utils/attachment-url.ts`
	// (prefixo resolvido por `utils/api-assets.ts`).
	function toAttachmentItem(attachment: RequesterAttachment): AttachmentListItem {
		return toAttachmentListItem(attachment, attachment.id);
	}

	function formatBytes(bytes: number): string {
		if (bytes < 1024) return `${bytes} B`;
		if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
		return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
	}

	async function downloadAttachment(attachment: RequesterAttachment): Promise<void> {
		const result = await downloadConversationAttachment(
			details.protocol,
			attachment.downloadUrl,
			identity
		);

		if (!result.ok) {
			toastState.add(result.error.message, 'error');
			return;
		}

		triggerBlobDownload(result.data.blob, result.data.fileName);
	}

	function formatSchedule(preferences: string[] | null): string {
		if (!preferences || preferences.length === 0) return '---';
		return preferences.map((p) => formatDateTime(p)).join('  •  ');
	}

	function emit(path: string): (value: string) => void {
		return (value: string) => onFieldChange?.(path, value);
	}

	function emitBlur(path: string): () => void {
		return () => onFieldBlur?.(path);
	}

	function err(path: string): string {
		return errors[path] ?? '';
	}

	function updateSchedulePreference(index: number, value: string): void {
		if (!draft) return;
		const preferences = [...(draft.schedulePreferences ?? [])];
		preferences[index] = value;
		onScheduleChange?.(preferences);
	}

	function addSchedulePreference(): void {
		if (!draft) return;
		const preferences = [...(draft.schedulePreferences ?? [])];
		if (preferences.length < 3) onScheduleChange?.([...preferences, '']);
	}

	function removeSchedulePreference(index: number): void {
		if (!draft) return;
		onScheduleChange?.(
			(draft.schedulePreferences ?? []).filter((_, itemIndex) => itemIndex !== index)
		);
	}

	function openAttachmentPicker(): void {
		attachmentInput?.click();
	}

	function addAttachments(files: FileList | null): void {
		if (!draft || !files || files.length === 0 || !isAuthenticated(details)) return;
		const result = queueRequesterEditAttachments(
			draft.newAttachments ?? [],
			Array.from(files),
			activeAttachmentCount
		);
		onAttachmentsChange?.(result.files, result.error ?? undefined);
	}

	function isRemovableAttachment(attachment: RequesterAttachment): boolean {
		return attachment.origin === 'request';
	}

	function isPendingRemoval(attachmentId: string): boolean {
		return removedAttachmentIds.includes(attachmentId);
	}

	function toggleAttachmentRemoval(attachment: RequesterAttachment): void {
		if (!draft || !isRemovableAttachment(attachment)) return;
		const current = draft.removeAttachmentIds ?? [];
		const next = current.includes(attachment.id)
			? current.filter((attachmentId) => attachmentId !== attachment.id)
			: [...current, attachment.id];
		onAttachmentRemovalChange?.(next);
	}

	function removeQueuedAttachment(index: number): void {
		if (!draft) return;
		onAttachmentsChange?.(
			(draft.newAttachments ?? []).filter((_, fileIndex) => fileIndex !== index)
		);
	}
</script>

<div class="requester-details" id="requester-details" aria-busy={editing && isSaving}>
	{#if editing}
		<div class="edit-toolbar" role="group" aria-label="Ações de edição">
			<div class="edit-toolbar__status">
				<div class="edit-toolbar__notice" aria-live="polite">
					{#if hasUnsavedChanges}
						<Icon iconName="info" iconSize="sm" />
						<span>Alterações não salvas</span>
					{/if}
				</div>
				{#if saveError}
					<p class="edit-toolbar__error" role="alert">{saveError}</p>
				{/if}
			</div>
			<div class="edit-toolbar__actions">
				<Button
					variant="primary"
					disabled={isSaving}
					loading={isSaving}
					title={isSaving ? 'Salvando alterações…' : 'Salvar alterações'}
					onclick={() => onSave?.()}
				>
					<Icon iconName="check" iconSize="sm" />
					<span>{isSaving ? 'Salvando…' : 'Salvar'}</span>
				</Button>
				<Button
					variant="outline-neutral"
					disabled={isSaving}
					title="Descartar alterações e sair do modo de edição"
					onclick={() => onCancel?.()}
				>
					<Icon iconName="close" iconSize="sm" />
					<span>Cancelar</span>
				</Button>
			</div>
		</div>
	{/if}

	{#key editing}
		{#if details.lastTechnicalMessage && details.lastTechnicalMessage.trim() !== ''}
			<ToggleSection id="tracking-return" title="RETORNO DA EQUIPE" open={true}>
				<Field label="Mensagem da equipe" value={details.lastTechnicalMessage} multiline />
			</ToggleSection>
		{/if}
		<ToggleSection id="tracking-requester" title="IDENTIFICAÇÃO DO SOLICITANTE" open={true}>
			<div class="grid">
				<Field
					label="Nome"
					value={details.requester.fullName}
					isEditMode={editing}
					editable={false}
				/>
				<Field
					label="Email Corporativo"
					value={details.requester.corporateEmail}
					isEditMode={editing}
					editable={false}
				/>
				<Field
					label="Área do solicitante"
					value={details.requester.area}
					isEditMode={editing}
					maxlength={REQUESTER_AREA_MAX_LENGTH}
					editValue={draft?.requester.area ?? ''}
					error={err('requester.area')}
					onEditInput={emit('requester.area')}
					onEditBlur={emitBlur('requester.area')}
				/>
				<Field
					label="Departamento"
					value={details.requester.department}
					isEditMode={editing}
					maxlength={REQUESTER_DEPARTMENT_MAX_LENGTH}
					editValue={draft?.requester.department ?? ''}
					error={err('requester.department')}
					onEditInput={emit('requester.department')}
					onEditBlur={emitBlur('requester.department')}
				/>
				<Field
					label="Gestor Responsável"
					value={details.requester.manager}
					isEditMode={editing}
					maxlength={REQUESTER_MANAGER_MAX_LENGTH}
					editValue={draft?.requester.manager ?? ''}
					error={err('requester.manager')}
					onEditInput={emit('requester.manager')}
					onEditBlur={emitBlur('requester.manager')}
				/>
				<Field
					label="Contato adicional"
					value={details.requester.additionalContact}
					isEditMode={editing}
					maxlength={REQUESTER_ADDITIONAL_CONTACT_MAX_LENGTH}
					editValue={draft?.requester.additionalContact ?? ''}
					error={err('requester.additionalContact')}
					onEditInput={emit('requester.additionalContact')}
					onEditBlur={emitBlur('requester.additionalContact')}
				/>
			</div>
		</ToggleSection>

		<ToggleSection id="tracking-demand" title="DETALHES DA DEMANDA" open={true}>
			<div class="grid">
				<Field
					label="Título Resumido"
					value={details.demand.title}
					isEditMode={editing}
					editValue={draft?.demand.title ?? ''}
					error={err('demand.title')}
					onEditInput={emit('demand.title')}
					onEditBlur={emitBlur('demand.title')}
				/>
				<Field
					label="Categoria"
					value={details.demand.category}
					isEditMode={editing}
					kind="select"
					options={CATEGORY_OPTIONS}
					editValue={draft?.demand.category ?? ''}
					error={err('demand.category')}
					onEditInput={emit('demand.category')}
					onEditBlur={emitBlur('demand.category')}
				/>
				<Field
					label="Nome do Processo Atual"
					value={details.demand.processName}
					isEditMode={editing}
					editValue={draft?.demand.processName ?? ''}
					error={err('demand.processName')}
					onEditInput={emit('demand.processName')}
					onEditBlur={emitBlur('demand.processName')}
				/>
				<Field
					label="Tipo de Solicitação"
					value={details.demand.requestType}
					isEditMode={editing}
					kind="select"
					options={REQUEST_TYPE_OPTIONS}
					editValue={draft?.demand.requestType ?? ''}
					error={err('demand.requestType')}
					onEditInput={emit('demand.requestType')}
					onEditBlur={emitBlur('demand.requestType')}
				/>
			</div>
			<div class="multiline-stack">
				<Field
					label="Descrição da necessidade"
					value={details.demand.description}
					multiline
					isEditMode={editing}
					kind="textarea"
					editValue={draft?.demand.description ?? ''}
					error={err('demand.description')}
					onEditInput={emit('demand.description')}
					onEditBlur={emitBlur('demand.description')}
				/>
				<Field
					label="Problema ou oportunidade"
					value={details.demand.problem}
					multiline
					isEditMode={editing}
					kind="textarea"
					editValue={draft?.demand.problem ?? ''}
					error={err('demand.problem')}
					onEditInput={emit('demand.problem')}
					onEditBlur={emitBlur('demand.problem')}
				/>
				<Field
					label="Resultado esperado"
					value={details.demand.expectedResult}
					multiline
					isEditMode={editing}
					kind="textarea"
					editValue={draft?.demand.expectedResult ?? ''}
					error={err('demand.expectedResult')}
					onEditInput={emit('demand.expectedResult')}
					onEditBlur={emitBlur('demand.expectedResult')}
				/>
				<Field
					label="Justificativa da solicitação"
					value={details.demand.justification}
					multiline
					isEditMode={editing}
					kind="textarea"
					editValue={draft?.demand.justification ?? ''}
					error={err('demand.justification')}
					onEditInput={emit('demand.justification')}
					onEditBlur={emitBlur('demand.justification')}
				/>
			</div>
		</ToggleSection>

		{#if isAuthenticated(details)}
			<ToggleSection id="tracking-operational" title="PROCESSO ATUAL" open={editing}>
				<div class="grid">
					<Field
						label="Frequência de Execução"
						value={details.operational.executionFrequency}
						isEditMode={editing}
						kind="select"
						options={FREQUENCY_OPTIONS}
						editValue={draft?.operational.executionFrequency ?? ''}
						error={err('operational.executionFrequency')}
						onEditInput={emit('operational.executionFrequency')}
						onEditBlur={emitBlur('operational.executionFrequency')}
					/>
					<Field
						label="Volumetria Aproximada"
						value={details.operational.volumetry}
						isEditMode={editing}
						editValue={draft?.operational.volumetry ?? ''}
						error={err('operational.volumetry')}
						onEditInput={emit('operational.volumetry')}
						onEditBlur={emitBlur('operational.volumetry')}
					/>
					<Field
						label="Pessoas Envolvidas"
						value={details.operational.peopleInvolved ?? '---'}
						isEditMode={editing}
						kind="number"
						min="1"
						step="1"
						editValue={draft?.operational.peopleInvolved ?? ''}
						error={err('operational.peopleInvolved')}
						onEditInput={emit('operational.peopleInvolved')}
						onEditBlur={emitBlur('operational.peopleInvolved')}
					/>
					<Field
						label="Tempo Médio de Execução"
						value={details.operational.averageExecutionTime}
						isEditMode={editing}
						editValue={draft?.operational.averageExecutionTime ?? ''}
						error={err('operational.averageExecutionTime')}
						onEditInput={emit('operational.averageExecutionTime')}
						onEditBlur={emitBlur('operational.averageExecutionTime')}
					/>
					<Field
						label="Esforço Mensal (horas)"
						value={details.operational.monthlyEffortHours ?? '---'}
						isEditMode={editing}
						kind="number"
						min="0"
						step="0.1"
						editValue={draft?.operational.monthlyEffortHours ?? ''}
						error={err('operational.monthlyEffortHours')}
						onEditInput={emit('operational.monthlyEffortHours')}
						onEditBlur={emitBlur('operational.monthlyEffortHours')}
					/>
					<Field
						label="Sistemas Utilizados"
						value={details.operational.systemsUsed}
						isEditMode={editing}
						editValue={draft?.operational.systemsUsed ?? ''}
						error={err('operational.systemsUsed')}
						onEditInput={emit('operational.systemsUsed')}
						onEditBlur={emitBlur('operational.systemsUsed')}
					/>
					{#if editing}
						<YesNoDetailEditor
							label="Controles Manuais"
							display={formatYesNoDetail(details.operational.hasManualControls)}
							value={draft?.operational.hasManualControls}
							isEditMode
							detailLabel="Detalhamento dos controles manuais"
							choiceError={err('operational.hasManualControls')}
							detailError={err('operational.hasManualControlsDetail')}
							onChoiceInput={emit('operational.hasManualControls')}
							onDetailInput={emit('operational.hasManualControlsDetail')}
							onChoiceBlur={emitBlur('operational.hasManualControls')}
							onDetailBlur={emitBlur('operational.hasManualControlsDetail')}
						/>
					{:else}
						<Field
							label="Controles Manuais"
							value={formatYesNoDetail(details.operational.hasManualControls)}
						/>
					{/if}
				</div>
				<div class="multiline-stack">
					<Field
						label="Descrição do Processo"
						value={details.operational.processDescription}
						multiline
						isEditMode={editing}
						kind="textarea"
						editValue={draft?.operational.processDescription ?? ''}
						error={err('operational.processDescription')}
						onEditInput={emit('operational.processDescription')}
						onEditBlur={emitBlur('operational.processDescription')}
					/>
					<Field
						label="Etapas do Processo"
						value={details.operational.processSteps}
						multiline
						isEditMode={editing}
						kind="textarea"
						editValue={draft?.operational.processSteps ?? ''}
						error={err('operational.processSteps')}
						onEditInput={emit('operational.processSteps')}
						onEditBlur={emitBlur('operational.processSteps')}
					/>
				</div>
			</ToggleSection>

			<ToggleSection id="tracking-impacts-auth" title="IMPACTOS" open={editing}>
				<div class="grid">
					<Field
						label="Impacto Operacional"
						value={details.operational.operationalImpact}
						isEditMode={editing}
						kind="select"
						options={IMPACT_OPTIONS}
						editValue={draft?.operational.operationalImpact ?? ''}
						error={err('operational.operationalImpact')}
						onEditInput={emit('operational.operationalImpact')}
						onEditBlur={emitBlur('operational.operationalImpact')}
					/>
					<Field
						label="Criticidade Percebida"
						value={details.operational.perceivedCriticality}
						isEditMode={editing}
						kind="select"
						options={CRITICALITY_OPTIONS}
						editValue={draft?.operational.perceivedCriticality ?? ''}
						error={err('operational.perceivedCriticality')}
						onEditInput={emit('operational.perceivedCriticality')}
						onEditBlur={emitBlur('operational.perceivedCriticality')}
					/>
					<Field
						label="Prazo Desejado"
						value={formatDate(details.operational.desiredDeadline)}
						isEditMode={editing}
						kind="date"
						editValue={draft?.operational.desiredDeadline ?? ''}
						error={err('operational.desiredDeadline')}
						onEditInput={emit('operational.desiredDeadline')}
						onEditBlur={emitBlur('operational.desiredDeadline')}
					/>
				</div>
				<div class="multiline-stack">
					<Field
						label="Principais Riscos"
						value={details.operational.mainRisks}
						multiline
						isEditMode={editing}
						kind="textarea"
						editValue={draft?.operational.mainRisks ?? ''}
						error={err('operational.mainRisks')}
						onEditInput={emit('operational.mainRisks')}
						onEditBlur={emitBlur('operational.mainRisks')}
					/>
					<Field
						label="Impacto ao Cliente"
						value={details.operational.clientImpact}
						multiline
						isEditMode={editing}
						kind="textarea"
						editValue={draft?.operational.clientImpact ?? ''}
						error={err('operational.clientImpact')}
						onEditInput={emit('operational.clientImpact')}
						onEditBlur={emitBlur('operational.clientImpact')}
					/>
				</div>
			</ToggleSection>

			<ToggleSection
				id="tracking-complementary"
				title="DOCUMENTAÇÃO, DEPENDÊNCIAS E OUTROS"
				open={editing}
			>
				<div class="grid">
					{#if editing}
						<YesNoDetailEditor
							label="Possui Documentação de Processo"
							display={formatYesNoDetail(details.complementary?.hasProcessDocumentation)}
							value={draft?.complementary?.hasProcessDocumentation}
							isEditMode
							optional
							detailLabel="Detalhes da documentação"
							choiceError={err('complementary.hasProcessDocumentation')}
							detailError={err('complementary.hasProcessDocumentationDetail')}
							onChoiceInput={emit('complementary.hasProcessDocumentation')}
							onDetailInput={emit('complementary.hasProcessDocumentationDetail')}
							onChoiceBlur={emitBlur('complementary.hasProcessDocumentation')}
							onDetailBlur={emitBlur('complementary.hasProcessDocumentationDetail')}
						/>
						<YesNoDetailEditor
							label="Possui Solução Similar"
							display={formatYesNoDetail(details.complementary?.hasSimilarSolution)}
							value={draft?.complementary?.hasSimilarSolution}
							isEditMode
							optional
							detailLabel="Detalhes da solução semelhante"
							choiceError={err('complementary.hasSimilarSolution')}
							detailError={err('complementary.hasSimilarSolutionDetail')}
							onChoiceInput={emit('complementary.hasSimilarSolution')}
							onDetailInput={emit('complementary.hasSimilarSolutionDetail')}
							onChoiceBlur={emitBlur('complementary.hasSimilarSolution')}
							onDetailBlur={emitBlur('complementary.hasSimilarSolutionDetail')}
						/>
						<YesNoDetailEditor
							label="Depende de Outras Áreas"
							display={formatYesNoDetail(details.complementary?.dependsOnOtherAreas)}
							value={draft?.complementary?.dependsOnOtherAreas}
							isEditMode
							optional
							detailLabel="Quais áreas?"
							choiceError={err('complementary.dependsOnOtherAreas')}
							detailError={err('complementary.dependsOnOtherAreasDetail')}
							onChoiceInput={emit('complementary.dependsOnOtherAreas')}
							onDetailInput={emit('complementary.dependsOnOtherAreasDetail')}
							onChoiceBlur={emitBlur('complementary.dependsOnOtherAreas')}
							onDetailBlur={emitBlur('complementary.dependsOnOtherAreasDetail')}
						/>
						<YesNoDetailEditor
							label="Trata Dados Restritos"
							display={formatYesNoDetail(details.complementary?.handlesRestrictedInfo)}
							value={draft?.complementary?.handlesRestrictedInfo}
							isEditMode
							optional
							detailLabel="Detalhes de LGPD/Sigilo"
							choiceError={err('complementary.handlesRestrictedInfo')}
							detailError={err('complementary.handlesRestrictedInfoDetail')}
							onChoiceInput={emit('complementary.handlesRestrictedInfo')}
							onDetailInput={emit('complementary.handlesRestrictedInfoDetail')}
							onChoiceBlur={emitBlur('complementary.handlesRestrictedInfo')}
							onDetailBlur={emitBlur('complementary.handlesRestrictedInfoDetail')}
						/>
					{:else}
						<Field
							label="Possui Documentação de Processo"
							value={formatYesNoDetail(details.complementary?.hasProcessDocumentation)}
						/>
						<Field
							label="Possui Solução Similar"
							value={formatYesNoDetail(details.complementary?.hasSimilarSolution)}
						/>
						<Field
							label="Depende de Outras Áreas"
							value={formatYesNoDetail(details.complementary?.dependsOnOtherAreas)}
						/>
						<Field
							label="Trata Dados Restritos"
							value={formatYesNoDetail(details.complementary?.handlesRestrictedInfo)}
						/>
					{/if}
				</div>
				<div class="multiline-stack">
					<Field
						label="Observações Adicionais"
						value={details.complementary?.additionalNotes}
						multiline
						isEditMode={editing}
						kind="textarea"
						editValue={draft?.complementary?.additionalNotes ?? ''}
						error={err('complementary.additionalNotes')}
						onEditInput={emit('complementary.additionalNotes')}
						onEditBlur={emitBlur('complementary.additionalNotes')}
					/>
				</div>
				<div class="sub-block">
					<p class="sub-title">Preferências de Horários</p>
					{#if editing && draft}
						<div class="schedule-editor">
							{#each draft.schedulePreferences ?? [] as preference, index (index)}
								<div class="schedule-editor__item">
									<label for="schedule-preference-{index}">Opção {index + 1}</label>
									<div class="schedule-editor__controls">
										<input
											id="schedule-preference-{index}"
											type="datetime-local"
											value={preference}
											disabled={isSaving}
											aria-invalid={Boolean(err(`schedulePreferences.${index}`))}
											aria-describedby={err(`schedulePreferences.${index}`)
												? `schedule-preference-error-${index}`
												: undefined}
											oninput={(event) =>
												updateSchedulePreference(index, event.currentTarget.value)}
										/>
										<button
											type="button"
											class="remove-schedule-button"
											disabled={isSaving}
											aria-label="Remover horário {index + 1}"
											onclick={() => removeSchedulePreference(index)}
										>
											<Icon iconName="delete" iconSize="sm" />
										</button>
									</div>
									{#if err(`schedulePreferences.${index}`)}
										<p id="schedule-preference-error-{index}" class="field-error" role="alert">
											{err(`schedulePreferences.${index}`)}
										</p>
									{/if}
								</div>
							{/each}
							{#if (draft.schedulePreferences ?? []).length < 3}
								<button
									type="button"
									class="add-schedule-button"
									disabled={isSaving}
									onclick={addSchedulePreference}
								>
									<Icon iconName="addCircle" iconSize="sm" />
									<span>Adicionar horário</span>
								</button>
							{/if}
							{#if err('schedulePreferences')}
								<p class="field-error" role="alert">{err('schedulePreferences')}</p>
							{/if}
							<p class="editor-hint">Informe de 1 a 3 opções de horário.</p>
						</div>
					{:else}
						<p class="fallback-text">{formatSchedule(details.schedulePreferences)}</p>
					{/if}
				</div>
			</ToggleSection>
		{:else}
			<ToggleSection id="tracking-impacts" title="IMPACTOS" open={false}>
				<div class="grid">
					<Field label="Impacto Operacional" value={details.impacts.operationalImpact} />
					<Field label="Criticidade Percebida" value={details.impacts.perceivedCriticality} />
					<Field label="Prazo Desejado" value={formatDate(details.impacts.desiredDeadline)} />
				</div>
				<div class="multiline-stack">
					<Field label="Principais Riscos" value={details.impacts.mainRisks} multiline />
					<Field label="Impacto ao Cliente" value={details.impacts.clientImpact} multiline />
				</div>
			</ToggleSection>
		{/if}

		<ToggleSection id="tracking-attachments" title="ANEXOS" open={editing}>
			{#if isAuthenticated(details)}
				{#if editing && draft}
					<div class="attachment-editor">
						<p class="editor-hint">
							{activeAttachmentCount + (draft.newAttachments?.length ?? 0)} de
							{MAX_REQUEST_ATTACHMENTS} anexos no total. Cada arquivo pode ter até
							{MAX_FILE_SIZE / (1024 * 1024)} MB. Formatos: {ALLOWED_FILE_EXTENSIONS.join(', ')}.
						</p>
						{#if removedAttachmentIds.length > 0}
							<p class="editor-hint removal-hint">
								{#if removedAttachmentIds.length === 1}
									1 anexo marcado para remoção ao salvar.
								{:else}
									{removedAttachmentIds.length} anexos marcados para remoção ao salvar.
								{/if}
							</p>
						{/if}
						<p class="editor-hint">
							Anexos da solicitação podem ser removidos; anexos de pendências permanecem somente
							leitura.
						</p>
						<input
							bind:this={attachmentInput}
							class="attachment-input"
							type="file"
							multiple
							accept={ALLOWED_FILE_EXTENSIONS.join(',')}
							aria-label="Selecionar novos anexos"
							disabled={isSaving}
							onchange={(event) => {
								addAttachments(event.currentTarget.files);
								event.currentTarget.value = '';
							}}
						/>
						<Button variant="outline-neutral" disabled={isSaving} onclick={openAttachmentPicker}>
							<Icon iconName="addCircle" iconSize="sm" />
							<span>Adicionar anexos</span>
						</Button>
						{#if err('attachments')}
							<p class="field-error" role="alert">{err('attachments')}</p>
						{/if}
						{#if (draft.newAttachments ?? []).length > 0}
							<ul class="attachments-list queued-attachments">
								{#each draft.newAttachments ?? [] as file, index (index)}
									<li class="attachment-item">
										<span class="attachment-info">
											<span class="attachment-name">{file.name}</span>
											<span class="attachment-meta">{formatBytes(file.size)}</span>
										</span>
										<button
											type="button"
											class="remove-queued-attachment"
											disabled={isSaving}
											aria-label="Remover arquivo {file.name}"
											onclick={() => removeQueuedAttachment(index)}
										>
											<Icon iconName="delete" iconSize="sm" />
										</button>
									</li>
								{/each}
							</ul>
						{/if}
					</div>
					{#if details.attachments.length > 0}
						<ul class="attachments-list">
							{#each details.attachments as attachment (attachment.id)}
								<li class="attachment-item" class:pending-removal={isPendingRemoval(attachment.id)}>
									<span class="attachment-info">
										<span class="attachment-name">{attachment.fileName}</span>
										<span class="attachment-meta"
											>{attachment.mimeType} • {formatBytes(attachment.sizeBytes)}</span
										>
										{#if isPendingRemoval(attachment.id)}
											<span class="removal-pending-label">Remoção pendente ao salvar</span>
										{/if}
									</span>
									{#if attachment.canDownload}
										<span class="attachment-actions">
											<a
												href={buildAttachmentViewUrl(attachment.downloadUrl)}
												target="_blank"
												rel="external noopener noreferrer"
												class="attachment-link"
												aria-label={`Visualizar ${attachment.fileName} em nova aba`}
											>
												Visualizar
											</a>
											<button
												type="button"
												class="attachment-link"
												onclick={() => void downloadAttachment(attachment)}
												aria-label={`Baixar ${attachment.fileName}`}
											>
												Baixar
											</button>
										</span>
									{:else}
										<button
											type="button"
											class="attachment-link disabled"
											disabled
											title="Download indisponível"
											aria-disabled="true"
										>
											Download indisponível
										</button>
									{/if}
									{#if editing && isRemovableAttachment(attachment)}
										<button
											type="button"
											class="remove-existing-attachment"
											disabled={isSaving}
											aria-label={isPendingRemoval(attachment.id)
												? `Desfazer remoção de ${attachment.fileName}`
												: `Remover anexo ${attachment.fileName}`}
											onclick={() => toggleAttachmentRemoval(attachment)}
										>
											<Icon
												iconName={isPendingRemoval(attachment.id) ? 'close' : 'delete'}
												iconSize="sm"
											/>
											<span>{isPendingRemoval(attachment.id) ? 'Desfazer' : 'Remover'}</span>
										</button>
									{/if}
								</li>
							{/each}
						</ul>
					{:else if (draft?.newAttachments?.length ?? 0) === 0}
						<p class="fallback-text">Nenhum anexo enviado.</p>
					{/if}
				{:else}
					<AttachmentList
						protocol={details.protocol}
						attachments={details.attachments.map(toAttachmentItem)}
					/>
				{/if}
			{:else if details.attachments.length === 0}
				<p class="fallback-text">Nenhum anexo enviado — ---</p>
			{:else}
				<ul class="attachments-list">
					{#each details.attachments as attachment (attachment.id)}
						<li class="attachment-item">
							<span class="attachment-name">{attachment.fileName}</span>
							<span class="attachment-meta"
								>{attachment.mimeType} • {formatBytes(attachment.sizeBytes)}</span
							>
							{#if attachment.canDownload}
								<button
									type="button"
									class="attachment-link"
									onclick={() => void downloadAttachment(attachment)}
									aria-label={`Baixar ${attachment.fileName}`}
								>
									Baixar
								</button>
							{:else}
								<button
									type="button"
									class="attachment-link disabled"
									disabled
									title="Download indisponível"
									aria-disabled="true"
								>
									Download indisponível
								</button>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
			<div class="meta-footer">
				<div class="grid">
					<Field label="Data de Abertura" value={formatDateTime(details.openedAt)} />
					<Field label="Última Atualização" value={formatDateTime(details.lastUpdate)} />
				</div>
			</div>
		</ToggleSection>
	{/key}
</div>

<style>
	.requester-details {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
	}

	.requester-details :global(.toggle-section) {
		padding-bottom: var(--spacing-md);
	}

	.requester-details :global(.toggle-section:last-child) {
		padding-bottom: 0;
	}

	.requester-details :global(.inner) {
		padding: 4px 20px var(--spacing-md);
	}

	.edit-toolbar {
		position: sticky;
		/* No desktop não há mais topbar; no mobile a barra de menu do shell
		   ocupa 56px e o toolbar precisa parar abaixo dela. */
		top: 0;
		z-index: 10;
		/* Fundo opaco + padding completo: cobre o conteúdo que rola por baixo
		   sem encostar nos botões. */
		background: var(--white);
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: nowrap;
		gap: var(--spacing-sm);
		padding: var(--spacing-sm) var(--spacing-md);
		border-bottom: 1px solid var(--white-gray);
		box-shadow: var(--regular-shadow);
	}

	@media (max-width: 1024px) {
		.edit-toolbar {
			top: var(--mobile-bar-height);
		}
	}

	.edit-toolbar__actions {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--spacing-sm);
		margin-left: auto;
		flex-shrink: 0;
	}

	.edit-toolbar__status {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--spacing-xs);
		min-width: 0;
	}

	.edit-toolbar__notice {
		display: flex;
		align-items: center;
		gap: var(--spacing-xs);
		min-width: 0;
		color: var(--text-color-primary);
		font-family: var(--font-inter);
		font-size: 13px;
		font-weight: 500;
		line-height: 1.4;
	}

	.edit-toolbar__error {
		margin: 0;
		color: var(--status-red);
		font-family: var(--font-inter);
		font-size: 13px;
		line-height: 1.4;
	}

	/* Ícone só de atenção: token de warning (âmbar no claro, âmbar claro no escuro). */
	.edit-toolbar__notice :global(.material-symbols-outlined) {
		color: var(--status-warning);
	}

	/* Botões compactos e com a mesma altura, só nesta barra. */
	.edit-toolbar__actions :global(button) {
		min-height: 36px;
		padding-block: var(--spacing-xs);
	}

	.grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--spacing-md) var(--spacing-lg);
		margin-bottom: var(--spacing-md);
		align-items: start;
	}

	.grid:last-child {
		margin-bottom: 0;
	}

	.multiline-stack {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
		min-width: 0;
	}

	.sub-block {
		margin-top: var(--spacing-lg);
		padding-top: var(--spacing-md);
		border-top: 1px solid var(--white-gray);
	}

	.sub-title {
		font-family: var(--font-inter);
		font-size: 12px;
		font-weight: 700;
		color: var(--black);
		letter-spacing: 0.02em;
		margin: 0 0 8px 0;
	}

	.schedule-editor,
	.attachment-editor {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--spacing-sm);
	}

	.schedule-editor__item {
		width: min(100%, 420px);
	}

	.schedule-editor__item label {
		display: block;
		margin-bottom: var(--spacing-xs);
		color: var(--text-color-primary);
		font-family: var(--font-inter);
		font-size: 13px;
	}

	.schedule-editor__controls {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);
	}

	.schedule-editor__controls input {
		width: 100%;
		min-height: 40px;
		padding: var(--spacing-sm) var(--spacing-md);
		border: var(--border-default);
		border-radius: var(--radius-sm);
		background: var(--surface);
		color: var(--text-color-primary);
		font: inherit;
	}

	.schedule-editor__controls input:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.schedule-editor__controls input[aria-invalid='true'] {
		border-color: var(--status-red);
	}

	.add-schedule-button,
	.remove-schedule-button,
	.remove-queued-attachment,
	.remove-existing-attachment {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--spacing-xs);
		padding: var(--spacing-xs) var(--spacing-sm);
		border: none;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--secondary-color);
		cursor: pointer;
		font: var(--label);
	}

	.remove-schedule-button,
	.remove-queued-attachment,
	.remove-existing-attachment {
		color: var(--gray);
	}

	.remove-schedule-button:hover:not(:disabled),
	.remove-queued-attachment:hover:not(:disabled),
	.remove-existing-attachment:hover:not(:disabled) {
		color: var(--status-red);
		background: var(--status-red-bg);
	}

	.add-schedule-button:hover:not(:disabled) {
		background: var(--tint);
	}

	.add-schedule-button:focus-visible,
	.remove-schedule-button:focus-visible,
	.remove-queued-attachment:focus-visible,
	.remove-existing-attachment:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.add-schedule-button:disabled,
	.remove-schedule-button:disabled,
	.remove-queued-attachment:disabled,
	.remove-existing-attachment:disabled {
		cursor: not-allowed;
		opacity: 0.6;
	}

	.field-error {
		margin: var(--spacing-xs) 0 0;
		color: var(--status-red);
		font-family: var(--font-inter);
		font-size: 13px;
	}

	.editor-hint {
		margin: 0;
		color: var(--gray);
		font-family: var(--font-inter);
		font-size: 13px;
	}

	.attachment-input {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
	}

	.queued-attachments {
		margin-top: var(--spacing-sm);
	}

	.remove-queued-attachment {
		padding: var(--spacing-xs);
	}

	.attachments-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: row;
		flex-wrap: wrap;
		gap: 12px;
	}

	.attachment-item {
		display: inline-flex;
		align-items: center;
		gap: 12px;
		padding: 10px 12px;
		background: var(--surface);
		border: 1px solid var(--border-color);
		border-radius: var(--radius-sm);
		flex: 0 0 auto;
		max-width: 100%;
		color: var(--gray);
	}

	.attachment-info {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.attachment-name {
		font-family: var(--font-inter);
		font-size: 14px;
		font-weight: 600;
		color: var(--black);
		overflow-wrap: anywhere;
	}

	.attachment-meta {
		font-family: var(--font-inter);
		font-size: 12px;
		color: var(--gray);
	}

	.attachment-actions {
		display: inline-flex;
		align-items: center;
		gap: 12px;
	}

	.attachment-link {
		font-family: var(--font-inter);
		font-size: 13px;
		font-weight: 600;
		color: var(--secondary-color);
		text-decoration: none;
		background: none;
		border: none;
		cursor: pointer;
		padding: 0;
	}

	.attachment-link:hover:not(:disabled) {
		text-decoration: underline;
	}

	.attachment-link:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.attachment-link:disabled {
		cursor: progress;
	}

	.attachment-link.disabled {
		color: var(--gray);
		cursor: not-allowed;
		text-decoration: none;
		opacity: 0.7;
	}

	.removal-hint,
	.removal-pending-label {
		color: var(--status-red);
	}

	.removal-pending-label {
		font-family: var(--font-inter);
		font-size: 12px;
		font-weight: 600;
	}

	.attachment-item.pending-removal {
		border-color: var(--status-red);
		background: var(--status-red-bg);
	}

	.attachment-item.pending-removal .attachment-name {
		text-decoration: line-through;
	}

	.fallback-text {
		font-family: var(--font-inter);
		font-size: 14px;
		color: var(--gray);
		margin: 0;
	}

	.meta-footer {
		margin-top: var(--spacing-lg);
		padding-top: var(--spacing-md);
		border-top: 1px solid var(--white-gray);
	}

	@media (max-width: 768px) {
		.grid {
			grid-template-columns: 1fr;
		}
	}
</style>
