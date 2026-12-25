<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onDestroy, untrack } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import DuplicateAlertModal from './DuplicateAlertModal.svelte';
	import StepComplementary from './StepComplementary.svelte';
	import StepDemand from './StepDemand.svelte';
	import StepIdentification from './StepIdentification.svelte';
	import StepOperational from './StepOperational.svelte';
	import StepsForm from './StepsForm.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { createDuplicateAlertFlow } from './duplicate-alert-flow.svelte';
	import { clearProtocol, loadProtocol, saveProtocol } from '$lib/services/last-protocol.service';
	import { submitDemand } from '$lib/services/request.service';
	import {
		clearDraft,
		loadDraft,
		saveDraft,
		type SolicitationDraft
	} from '$lib/services/solicitation-draft.service';
	import { discardRequestDraft, saveRequestDraft } from '$lib/services/request-draft.service';
	import type { SessionUser } from '$lib/types/auth';
	import type { SolicitationMode } from '$lib/types/portal-config';
	import type { RequesterProfileBlock } from '$lib/types/user';
	import type {
		ComplementaryData,
		CreateRequestPayload,
		Criticality,
		DemandBlock,
		DemandData,
		Frequency,
		IdentificationData,
		OperationalData,
		OperationalImpact,
		RequestCategory,
		RequestType,
		YesNo,
		YesNoDetail
	} from '$lib/types/request';

	interface Props {
		user?: SessionUser | null;
		requesterProfile?: RequesterProfileBlock | null;
		solicitationMode: SolicitationMode;
		initialDraft?: SolicitationDraft | null;
		categoryOptions?: { value: string; label: string }[];
	}

	let {
		user = null,
		requesterProfile = null,
		solicitationMode,
		initialDraft = null,
		categoryOptions = []
	}: Props = $props();

	const hasSession = $derived(Boolean(user));
	const shouldLockIdentity = $derived(solicitationMode === 'AUTHENTICATED' && hasSession);
	// Rascunho retomável no servidor: sempre que houver sessão autenticada. Sem
	// login (tela pública) o rascunho permanece apenas no dispositivo.
	const shouldSyncServerDraft = $derived(hasSession);
	const lockedRequesterFields = $derived.by(() => {
		const fields: (keyof IdentificationData)[] = [];
		if (requesterProfile?.area?.trim()) fields.push('area');
		if (requesterProfile?.department?.trim()) fields.push('department');
		if (requesterProfile?.manager?.trim()) fields.push('manager');
		return fields;
	});
	const lockedFieldsForStep1 = $derived.by(() => {
		const base: (keyof IdentificationData)[] = shouldLockIdentity
			? ['fullName', 'corporateEmail']
			: [];
		return [...base, ...lockedRequesterFields];
	});

	const steps = [
		{ id: 1, label: 'Identificação' },
		{ id: 2, label: 'Demanda' },
		{ id: 3, label: 'Operacional' },
		{ id: 4, label: 'Complementar' }
	];

	let currentStep = $state(1);
	let completedSteps = $state(new Set<number>());
	let visitedSteps = $state(new Set<number>([1]));
	let isSubmitting = $state(false);
	let submitted = $state(false);
	let submittedProtocol = $state('');
	let submitError = $state('');
	let protocolCopied = $state(false);

	// Alerta de duplicidade (RF16): estado transitório da tela, fora do rascunho
	// do localStorage. A consulta roda ao tentar concluir a Demanda e só a alta
	// bloqueia, abrindo o modal antes de avançar.
	const duplicateFlow = createDuplicateAlertFlow({
		getDemand: () => buildDemandBlock(),
		isOnDemandStep: () => currentStep === 2
	});

	let copyTimeout: ReturnType<typeof setTimeout> | undefined;

	async function copyProtocol() {
		try {
			await navigator.clipboard.writeText(submittedProtocol);
			protocolCopied = true;
			clearTimeout(copyTimeout);
			copyTimeout = setTimeout(() => (protocolCopied = false), 2000);
		} catch {
			// Permissão de clipboard negada — o protocolo permanece visível na tela.
		}
	}

	function getSessionIdentity(): Pick<IdentificationData, 'fullName' | 'corporateEmail'> {
		return hasSession
			? { fullName: user?.name ?? '', corporateEmail: user?.email ?? '' }
			: { fullName: '', corporateEmail: '' };
	}

	// Dados de solicitante salvos em "Meus dados" — pré-preenchem a etapa 1
	// quando o rascunho não tem valor para o campo.
	function getProfileRequester(): Pick<
		IdentificationData,
		'area' | 'department' | 'manager' | 'additionalContact'
	> {
		return {
			area: requesterProfile?.area ?? '',
			department: requesterProfile?.department ?? '',
			manager: requesterProfile?.manager ?? '',
			additionalContact: requesterProfile?.additionalContact ?? ''
		};
	}

	let identification = $state<IdentificationData>({
		...getSessionIdentity(),
		...getProfileRequester()
	});

	let demand = $state<DemandData>({
		title: '',
		category: '',
		processName: '',
		requestType: '',
		description: '',
		problem: '',
		justification: '',
		expectedResult: ''
	});

	let operational = $state<OperationalData>({
		processDescription: '',
		processSteps: '',
		systemsUsed: '',
		executionFrequency: '',
		volumetry: '',
		peopleInvolved: '',
		averageExecutionTime: '',
		monthlyEffortHours: '',
		hasManualControls: '',
		hasManualControlsDetail: '',
		mainRisks: '',
		clientImpact: '',
		operationalImpact: '',
		desiredDeadline: '',
		perceivedCriticality: ''
	});

	let complementary = $state<ComplementaryData>({
		hasProcessDocumentation: '',
		hasProcessDocumentationDetail: '',
		hasSimilarSolution: '',
		hasSimilarSolutionDetail: '',
		dependsOnOtherAreas: '',
		dependsOnOtherAreasDetail: '',
		handlesRestrictedInfo: '',
		handlesRestrictedInfoDetail: '',
		additionalNotes: '',
		files: [],
		preferredSchedule: []
	});

	type StepRef = { validate: () => boolean; clearErrors: () => void };

	let step1Ref = $state<StepRef>();
	let step2Ref = $state<StepRef>();
	let step3Ref = $state<StepRef>();
	let step4Ref = $state<StepRef>();

	function applyDraft(draft: SolicitationDraft): void {
		currentStep = draft.currentStep;
		completedSteps = new Set(draft.completedSteps);
		visitedSteps = new Set(draft.visitedSteps);

		// O rascunho manda; o perfil preenche apenas os campos ainda vazios.
		const fromProfile = getProfileRequester();
		const merged: IdentificationData = {
			...draft.identification,
			area: draft.identification.area || fromProfile.area,
			department: draft.identification.department || fromProfile.department,
			manager: draft.identification.manager || fromProfile.manager,
			additionalContact: draft.identification.additionalContact || fromProfile.additionalContact
		};

		// Campos travados pelo perfil ignoram valores antigos do rascunho — o
		// perfil é a fonte de verdade (admin pode tê-los alterado após o rascunho).
		if (lockedRequesterFields.includes('area')) merged.area = fromProfile.area;
		if (lockedRequesterFields.includes('department')) merged.department = fromProfile.department;
		if (lockedRequesterFields.includes('manager')) merged.manager = fromProfile.manager;

		identification = shouldLockIdentity ? { ...merged, ...getSessionIdentity() } : merged;
		// Cópias defensivas: o estado editável não compartilha referências com o
		// rascunho recebido pelo load.
		demand = { ...draft.demand };
		operational = { ...draft.operational };
		complementary = {
			...draft.complementary,
			files: draft.complementary.files.map((file) => ({ ...file })),
			preferredSchedule: [...draft.complementary.preferredSchedule]
		};
	}

	// Restaura a tela de sucesso após reload: o protocolo da última solicitação
	// persiste na sessão (issue #147). Sem rascunho ativo, mostra a solicitação
	// enviada — com o CTA de acompanhamento.
	function restoreSubmittedScreen(): void {
		const userId = user?.id ?? null;
		const restoredProtocol = loadProtocol();
		if (!initialDraft && !loadDraft(userId) && restoredProtocol) {
			submitted = true;
			submittedProtocol = restoredProtocol;
		}
	}

	// Servidor é a fonte de verdade no modo autenticado; o rascunho local cobre
	// falha de leitura ou ausência de rascunho no servidor. No público só há local.
	function hydrateInitialState(): void {
		if (initialDraft) applyDraft(initialDraft);

		if (!browser) return;

		if (!initialDraft) {
			const localDraft = loadDraft(user?.id ?? null);
			if (localDraft) applyDraft(localDraft);
		}
		restoreSubmittedScreen();
	}

	hydrateInitialState();

	let draft = $derived<SolicitationDraft>({
		version: 1,
		identification: { ...identification },
		demand: { ...demand },
		operational: { ...operational },
		complementary: {
			...complementary,
			preferredSchedule: [...complementary.preferredSchedule],
			// O binário (file) não é serializável — o rascunho guarda apenas metadados.
			files: complementary.files.map(({ id, fileName, mimeType, sizeBytes }) => ({
				id,
				fileName,
				mimeType,
				sizeBytes
			}))
		},
		currentStep,
		completedSteps: [...completedSteps],
		visitedSteps: [...visitedSteps]
	});

	const hydratedDraftSignature = untrack(() => JSON.stringify(draft));

	const SERVER_DRAFT_SAVE_DEBOUNCE_MS = 1500;

	let serverSaveTimer: ReturnType<typeof setTimeout> | undefined;
	let pendingServerSnapshot: SolicitationDraft | null = null;
	let serverSaveQueue: Promise<unknown> = Promise.resolve();
	let suppressDraftSync = $state(false);
	let isFirstSyncRun = true;

	function cancelScheduledServerSave(): void {
		clearTimeout(serverSaveTimer);
		serverSaveTimer = undefined;
		pendingServerSnapshot = null;
	}

	function flushScheduledServerSave(): void {
		const pending = pendingServerSnapshot;
		cancelScheduledServerSave();
		if (pending && shouldSyncServerDraft && !submitted && !isSubmitting && !suppressDraftSync) {
			void enqueueRequestDraftSave(pending);
		}
	}

	function enqueueRequestDraftSave(snapshot: SolicitationDraft): Promise<unknown> {
		// Serializa os PUTs para um snapshot antigo nunca sobrescrever um mais novo.
		serverSaveQueue = serverSaveQueue.then(() => saveRequestDraft(snapshot));
		return serverSaveQueue;
	}

	$effect(() => {
		const snapshot = draft;
		const submitting = isSubmitting;
		const isSubmitted = submitted;

		cancelScheduledServerSave();

		// Descarte manual (Cancelar): não ressuscita rascunho local nem agenda envio.
		if (suppressDraftSync) return;

		// Não grava rascunho após o envio (ou restauração da tela de sucesso):
		// senão um rascunho vazio sobrescreveria a sessão no reload.
		if (!isSubmitted) saveDraft(snapshot, user?.id ?? null);

		// Durante o envio não agenda PUT: ele poderia correr com o DELETE do
		// rascunho e recriá-lo no servidor após o sucesso.
		if (!shouldSyncServerDraft || isSubmitted || submitting) return;

		// O primeiro disparo é o estado hidratado; só persiste no servidor a
		// partir da primeira edição do usuário. A comparação com a assinatura
		// cobre edições feitas antes de o effect rodar pela primeira vez.
		if (isFirstSyncRun) {
			isFirstSyncRun = false;
			if (JSON.stringify(snapshot) === hydratedDraftSignature) return;
		}

		pendingServerSnapshot = snapshot;
		serverSaveTimer = setTimeout(() => {
			const pending = pendingServerSnapshot;
			pendingServerSnapshot = null;
			if (pending) void enqueueRequestDraftSave(pending);
		}, SERVER_DRAFT_SAVE_DEBOUNCE_MS);

		return () => clearTimeout(serverSaveTimer);
	});

	// Ao sair da rota com um debounce pendente, ainda tenta salvar o snapshot
	// mais recente no servidor (best-effort). Cancelar/envio já suprimiram o
	// agendamento e não passam por aqui.
	onDestroy(() => {
		flushScheduledServerSave();
		clearTimeout(copyTimeout);
	});

	function validateCurrentStep(): boolean {
		if (currentStep === 1) return step1Ref?.validate() ?? false;
		if (currentStep === 2) return step2Ref?.validate() ?? false;
		if (currentStep === 3) return step3Ref?.validate() ?? false;
		return step4Ref?.validate() ?? true;
	}

	function completeStepAndGoTo(completedStep: number, destination: number): void {
		flushScheduledServerSave();
		completedSteps = new Set([...completedSteps, completedStep]);
		visitedSteps = new Set([...visitedSteps, destination]);
		currentStep = destination;
	}

	function advanceFromCurrentStep(): void {
		completeStepAndGoTo(currentStep, currentStep + 1);
	}

	// Conclui a Demanda e segue para o destino do salto ou para a próxima etapa.
	function advanceAfterDemand(destination: number | null): void {
		completeStepAndGoTo(2, destination ?? currentStep + 1);
	}

	function buildDemandBlock(): DemandBlock {
		return {
			title: demand.title.trim(),
			category: demand.category as RequestCategory,
			processName: demand.processName.trim(),
			requestType: demand.requestType as RequestType,
			description: demand.description.trim(),
			problem: demand.problem.trim(),
			justification: demand.justification.trim(),
			expectedResult: demand.expectedResult.trim()
		};
	}

	async function handleNext() {
		if (duplicateFlow.isChecking) return;

		if (!validateCurrentStep()) {
			duplicateFlow.clearPendingDestination();
			return;
		}

		if (currentStep === 2) {
			const decision = await duplicateFlow.resolveAdvanceDecision();
			if (decision !== 'advance') return;

			const destination = duplicateFlow.activePendingStepId;
			duplicateFlow.clearPendingDestination();
			advanceAfterDemand(destination);
			return;
		}

		duplicateFlow.clearPendingDestination();
		advanceFromCurrentStep();
	}

	function handleReviewDuplicates(): void {
		duplicateFlow.review();
	}

	function handleCreateDespiteDuplicates(): void {
		const destination = duplicateFlow.acceptDuplicates();
		advanceAfterDemand(destination);
	}

	function handleBack() {
		if (duplicateFlow.isChecking) return;
		duplicateFlow.clearPendingDestination();

		if (currentStep > 1) {
			flushScheduledServerSave();
			currentStep = currentStep - 1;
		}
	}

	async function handleStepClick(stepId: number) {
		if (duplicateFlow.isChecking) return;
		if (!visitedSteps.has(stepId)) return;

		flushScheduledServerSave();

		// Qualquer salto para depois da Demanda passa pela aba 2: valida o bloco
		// e respeita o Alerta de duplicidade, mesmo vindo da etapa 1.
		if (stepId > 2 && currentStep < 3) {
			currentStep = 2;
			duplicateFlow.setPendingDestination(stepId);

			if (!validateCurrentStep()) {
				duplicateFlow.clearPendingDestination();
				return;
			}

			const decision = await duplicateFlow.resolveAdvanceDecision();
			if (decision === 'blocked') {
				if (!duplicateFlow.isDialogOpen) duplicateFlow.clearPendingDestination();
				return;
			}

			const destination = duplicateFlow.activePendingStepId ?? stepId;
			duplicateFlow.clearPendingDestination();
			completeStepAndGoTo(2, destination);
			return;
		}

		duplicateFlow.clearPendingDestination();
		currentStep = stepId;
	}

	function handleCancel() {
		resetForm();
		goto(resolve('/'));
	}

	async function goToSolicitation() {
		if (!submittedProtocol) return;
		await goto(resolve('/(public)/acompanhar/[protocolo]', { protocolo: submittedProtocol }));
	}

	function resetForm() {
		// Descarte local: o rascunho do servidor permanece para retomada.
		suppressDraftSync = true;
		cancelScheduledServerSave();
		clearDraft(user?.id ?? null);
		clearProtocol();
		duplicateFlow.reset();
		currentStep = 1;
		completedSteps = new Set();
		visitedSteps = new Set([1]);
		submitted = false;
		isSubmitting = false;
		submittedProtocol = '';
		submitError = '';
		protocolCopied = false;
		clearTimeout(copyTimeout);
		identification = {
			...getSessionIdentity(),
			...getProfileRequester()
		};
		demand = {
			title: '',
			category: '',
			processName: '',
			requestType: '',
			description: '',
			problem: '',
			justification: '',
			expectedResult: ''
		};
		operational = {
			processDescription: '',
			processSteps: '',
			systemsUsed: '',
			executionFrequency: '',
			volumetry: '',
			peopleInvolved: '',
			averageExecutionTime: '',
			monthlyEffortHours: '',
			hasManualControls: '',
			hasManualControlsDetail: '',
			mainRisks: '',
			clientImpact: '',
			operationalImpact: '',
			desiredDeadline: '',
			perceivedCriticality: ''
		};
		complementary = {
			hasProcessDocumentation: '',
			hasProcessDocumentationDetail: '',
			hasSimilarSolution: '',
			hasSimilarSolutionDetail: '',
			dependsOnOtherAreas: '',
			dependsOnOtherAreasDetail: '',
			handlesRestrictedInfo: '',
			handlesRestrictedInfoDetail: '',
			additionalNotes: '',
			files: [],
			preferredSchedule: []
		};
		step1Ref?.clearErrors();
		step2Ref?.clearErrors();
		step3Ref?.clearErrors();
		step4Ref?.clearErrors();
	}

	function toYesNoDetail(choice: YesNo | '', detail: string): YesNoDetail | undefined {
		if (!choice) return undefined;
		if (choice === 'Não') return false;
		const trimmed = detail.trim();
		return trimmed ? trimmed : undefined;
	}

	// Consumido pelo épico #52 — envio real via service.
	function buildPayload(): CreateRequestPayload {
		const hasProcessDocumentation = toYesNoDetail(
			complementary.hasProcessDocumentation,
			complementary.hasProcessDocumentationDetail
		);
		const hasSimilarSolution = toYesNoDetail(
			complementary.hasSimilarSolution,
			complementary.hasSimilarSolutionDetail
		);
		const dependsOnOtherAreas = toYesNoDetail(
			complementary.dependsOnOtherAreas,
			complementary.dependsOnOtherAreasDetail
		);
		const handlesRestrictedInfo = toYesNoDetail(
			complementary.handlesRestrictedInfo,
			complementary.handlesRestrictedInfoDetail
		);
		const additionalNotes = complementary.additionalNotes.trim() || undefined;

		const hasComplementaryContent =
			hasProcessDocumentation !== undefined ||
			hasSimilarSolution !== undefined ||
			dependsOnOtherAreas !== undefined ||
			handlesRestrictedInfo !== undefined ||
			additionalNotes !== undefined;

		const requesterIdentity = shouldLockIdentity
			? { fullName: user?.name ?? '', corporateEmail: user?.email ?? '' }
			: {
					fullName: identification.fullName.trim(),
					corporateEmail: identification.corporateEmail.trim()
				};

		return {
			requester: {
				...requesterIdentity,
				area: identification.area.trim(),
				department: identification.department.trim() || undefined,
				manager: identification.manager.trim(),
				additionalContact: identification.additionalContact.trim() || undefined
			},
			demand: buildDemandBlock(),
			operational: {
				processDescription: operational.processDescription.trim(),
				processSteps: operational.processSteps.trim(),
				systemsUsed: operational.systemsUsed.trim(),
				executionFrequency: operational.executionFrequency as Frequency,
				volumetry: operational.volumetry.trim(),
				peopleInvolved: Number(operational.peopleInvolved),
				averageExecutionTime: operational.averageExecutionTime.trim(),
				monthlyEffortHours: Number(operational.monthlyEffortHours),
				hasManualControls:
					operational.hasManualControls === 'Não'
						? false
						: operational.hasManualControlsDetail.trim(),
				mainRisks: operational.mainRisks.trim(),
				clientImpact: operational.clientImpact.trim(),
				operationalImpact: operational.operationalImpact as OperationalImpact,
				desiredDeadline: operational.desiredDeadline,
				perceivedCriticality: operational.perceivedCriticality as Criticality
			},
			complementary: hasComplementaryContent
				? {
						...(hasProcessDocumentation !== undefined ? { hasProcessDocumentation } : {}),
						...(hasSimilarSolution !== undefined ? { hasSimilarSolution } : {}),
						...(dependsOnOtherAreas !== undefined ? { dependsOnOtherAreas } : {}),
						...(handlesRestrictedInfo !== undefined ? { handlesRestrictedInfo } : {}),
						...(additionalNotes !== undefined ? { additionalNotes } : {})
					}
				: undefined,
			schedulePreferences:
				complementary.preferredSchedule.length > 0
					? complementary.preferredSchedule.filter(Boolean)
					: undefined
		};
	}

	async function handleSubmit() {
		const v1 = step1Ref?.validate() ?? false;
		const v2 = step2Ref?.validate() ?? false;
		const v3 = step3Ref?.validate() ?? false;
		const v4 = step4Ref?.validate() ?? true;

		if (!v1) {
			currentStep = 1;
			return;
		}
		if (!v2) {
			currentStep = 2;
			return;
		}
		if (!v3) {
			currentStep = 3;
			return;
		}
		if (!v4) return;

		// Envio em andamento: o effect de sincronização não agenda PUT enquanto
		// isSubmitting; um debounce pendente é cancelado e um PUT em voo é
		// aguardado antes do DELETE no sucesso.
		cancelScheduledServerSave();

		isSubmitting = true;
		completedSteps = new Set([...completedSteps, 1, 2, 3, 4]);
		submitError = '';

		// Binários presentes apenas na sessão atual — itens restaurados do
		// rascunho ficam com metadados e precisam ser reanexados.
		const attachments = complementary.files
			.map((entry) => entry.file)
			.filter((file): file is File => Boolean(file));

		const result = await submitDemand(buildPayload(), attachments);

		isSubmitting = false;

		if (result.ok) {
			// Limpeza local e protocolo são imediatos; o DELETE no servidor é
			// aguardado depois, sem alterar estado na continuação.
			submittedProtocol = result.data.protocol;
			submitted = true;
			clearDraft(user?.id ?? null);
			saveProtocol(result.data.protocol);
			if (shouldSyncServerDraft) {
				await serverSaveQueue;
				await discardRequestDraft();
			}
			return;
		}

		submitError = result.error.message;
		// Com isSubmitting=false o effect de sincronização reagenda o PUT
		// automaticamente a partir do rascunho atual.
	}
</script>

<div class="form-container">
	<header class="form-header">
		<h1>Cadastre sua Solicitação</h1>
	</header>

	<StepsForm
		{steps}
		current={currentStep}
		{completedSteps}
		{visitedSteps}
		disabled={isSubmitting || submitted || duplicateFlow.isChecking}
		onstepclick={handleStepClick}
	/>

	<div class="form-card">
		{#if submitted}
			<div class="success-message" role="status">
				<span class="success-icon" aria-hidden="true">
					<Icon iconName="check" iconSize="lg" />
				</span>
				<h3>Solicitação enviada com sucesso!</h3>
				<p>Sua demanda foi registrada e será analisada pela equipe responsável.</p>
				{#if submittedProtocol}
					<p class="success-protocol">
						Guarde o número do protocolo:
						<button
							type="button"
							class="protocol-copy"
							onclick={copyProtocol}
							title="Copiar protocolo"
						>
							{submittedProtocol}
							<Icon iconName="content_copy" />
						</button>
						{#if protocolCopied}
							<span class="copy-feedback" role="status">copiado</span>
						{/if}
					</p>
				{:else}
					<p class="success-protocol">Você pode acompanhar o andamento na página inicial.</p>
				{/if}
				<div class="success-btn">
					{#if submittedProtocol}
						<Button variant="primary" onclick={goToSolicitation}>Ver Solicitação</Button>
					{/if}
					<Button variant="outline" onclick={handleCancel} loading={isSubmitting}>
						<Icon iconName="home" />
						Ir para início</Button
					>
				</div>
			</div>
		{:else}
			<span
				class="sr-only"
				role="status"
				aria-live="polite"
				aria-atomic="true"
				aria-label="Alertas de duplicidade"
			>
				{duplicateFlow.announcement}
			</span>

			<div hidden={currentStep !== 1}>
				<StepIdentification
					bind:this={step1Ref}
					bind:data={identification}
					lockedFields={lockedFieldsForStep1}
				/>
			</div>
			<div hidden={currentStep !== 2}>
				<StepDemand bind:this={step2Ref} bind:data={demand} {categoryOptions} />
			</div>
			<div hidden={currentStep !== 3}>
				<StepOperational bind:this={step3Ref} bind:data={operational} />
			</div>
			<div hidden={currentStep !== 4}>
				<StepComplementary bind:this={step4Ref} bind:data={complementary} />
			</div>

			{#if submitError}
				<p class="form-error" role="alert">{submitError}</p>
			{/if}

			<footer class="form-actions">
				<Button
					variant="outline-neutral"
					onclick={handleCancel}
					disabled={duplicateFlow.isChecking}
				>
					Cancelar
				</Button>

				<div class="actions-right" aria-busy={duplicateFlow.isChecking}>
					{#if currentStep > 1}
						<Button variant="outline" onclick={handleBack} disabled={duplicateFlow.isChecking}>
							<Icon iconName="arrowBack" iconSize="md" />
							Voltar</Button
						>
					{/if}

					{#if currentStep < 4}
						<Button variant="primary" onclick={handleNext}>
							{#if duplicateFlow.isChecking}
								Verificando…
							{:else}
								Avançar
								<Icon iconName="arrowForward" iconSize="md" />
							{/if}
						</Button>
					{:else}
						<Button variant="primary" onclick={handleSubmit} loading={isSubmitting}>
							Enviar Solicitação
							<Icon iconName="send" iconSize="md" />
						</Button>
					{/if}
				</div>
			</footer>
		{/if}
	</div>

	{#if !submitted && duplicateFlow.isDialogOpen && duplicateFlow.highItems.length > 0}
		<DuplicateAlertModal
			duplicateRequests={duplicateFlow.highItems}
			onreview={handleReviewDuplicates}
			oncontinue={handleCreateDespiteDuplicates}
		/>
	{/if}
</div>

<style>
	.success-btn {
		display: flex;
		text-align: center;
		gap: var(--spacing-md);
	}
	.form-container {
		width: 100%;
		max-width: 1200px;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
	}

	.form-header {
		text-align: center;
		display: flex;
		flex-direction: column;
	}

	.form-header h1 {
		font: var(--h1);
		color: var(--heading-color);
	}

	.form-card {
		background-color: var(--white);
		border-radius: var(--radius-md);
		box-shadow: var(--regular-shadow);
		border: var(--border-default);
		padding: var(--spacing-lg);
		display: flex;
		flex-direction: column;
		gap: var(--spacing-lg);
	}

	.form-actions {
		display: flex;
		justify-content: right;
		align-items: center;
		gap: var(--spacing-sm);
		margin-top: var(--spacing-md);
		padding-top: var(--spacing-md);
	}

	.actions-right {
		display: flex;
		gap: var(--spacing-sm);
	}

	.success-message {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--spacing-md);
		padding: var(--spacing-xl);
		text-align: center;
	}

	.success-icon {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 64px;
		height: 64px;
		border-radius: 50%;
		background-color: var(--status-green-bg);
		color: var(--status-green);
	}

	.success-message h3 {
		font: var(--h3);
		color: var(--status-green);
	}

	.success-message p {
		font: var(--paragrafo);
		color: var(--gray);
	}

	.success-protocol {
		font: var(--paragrafo);
		color: var(--gray);
	}

	.protocol-copy {
		font: var(--label);
		color: var(--primary-color);
		letter-spacing: 0.05em;
	}

	.protocol-copy {
		padding: 0;
		border: none;
		background: none;
		cursor: pointer;
		text-decoration: underline dotted transparent;
		transition: var(--transition-default);
	}

	.protocol-copy:hover {
		text-decoration-color: currentColor;
	}

	.protocol-copy:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.copy-feedback {
		font: var(--label);
		color: var(--status-green);
	}

	.form-error {
		margin: 0;
		font: var(--paragrafo);
		color: var(--status-red);
		text-align: right;
	}
</style>
