<script lang="ts">
	import { page } from '$app/state';
	import { onDestroy, tick, untrack } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import ConversationPanel from '$lib/components/conversation/ConversationPanel.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import NotFoundState from '$lib/components/NotFoundState.svelte';
	import {
		clearRequesterIdentity,
		loadRequesterIdentity,
		saveRequesterIdentity
	} from '$lib/services/requester-identity.service';
	import {
		cancelRequest,
		getPublicTracking,
		getSessionTracking,
		getPendingItems,
		isAuthenticatedDetails,
		MAX_REQUEST_JUSTIFICATION_LENGTH,
		reopenRequest
	} from '$lib/services/requester-tracking.service';
	import { countUnreadRequesterItems } from '$lib/services/pendency.service';
	import { updateRequesterRequest } from '$lib/services/request.service';
	import { getRelatedTrackingRequests } from '$lib/services/tracking-duplicates.service';
	import type { DuplicateAlertItem } from '$lib/types/duplicate';
	import { notificationState } from '$lib/states/notification.svelte';
	import { toastState } from '$lib/states/toast.svelte';
	import type { ConversationReference } from '$lib/types/conversation';
	import type {
		DetailsState,
		RequesterIdentity,
		TrackingAccessState,
		TrackingDetailsResponse
	} from '$lib/types/requester-tracking';
	import {
		conversationSectionForReference,
		focusConversationSection,
		focusPendencyItem
	} from '$lib/utils/conversation-navigation';
	import { formatDate, formatDateTime } from '$lib/utils/dates';
	import ExportPdfButton from '$lib/components/ExportPdfButton.svelte';
	import { canExportRequesterPdf } from '$lib/services/access.service';
	import { exportRequesterRequestPdf } from '$lib/services/request-pdf.service';

	import { startDownload } from '$lib/utils/download';
	import { has } from '$lib/utils/permission-checks';
	import { isClosingStatus, statusThemeVars } from '$lib/utils/status';
	import type { PageProps } from './$types';
	import PublicValidationForm from './components/PublicValidationForm.svelte';
	import RequestOperationModal from './components/RequestOperationModal.svelte';
	import RequesterDetails from './components/RequesterDetails.svelte';
	import RelatedTrackingRequests from './components/RelatedTrackingRequests.svelte';
	import RequesterPendencies from './components/RequesterPendencies.svelte';
	import {
		applyRequesterFieldChange,
		isRequesterDraftDirty,
		toRequesterEditDraft,
		toRequesterUpdatePayload,
		validateRequesterEditDraft,
		validateRequesterEditField,
		type RequesterEditDraft
	} from './components/requester-edit-validation';

	let { data }: PageProps = $props();
	const discardId = $props.id();

	const protocol = $derived(data.protocol);
	const solicitationMode = $derived(data.solicitationMode);
	const user = $derived(data.user);
	const statuses = $derived(data.portalConfig.statuses);

	const needsValidation = $derived(solicitationMode === 'PUBLIC' && !user);
	// Transporte fixo da página: sessão (autenticado ou PUBLIC logado como
	// solicitante) ou identidade pública (`X-Requester-Identity`). A diferença
	// fica só na autenticação/transporte — a UI de pendências é a mesma.
	const viaSession = $derived(!needsValidation);

	interface TrackingView {
		protocol: string;
		viewer: string | null;
		viaSession: boolean;
	}

	const viewer = $derived(user ? JSON.stringify(user) : null);
	let view = $state.raw<TrackingView | null>(null);
	let detailsVersion = 0;
	let accessState = $state<TrackingAccessState>('checking');
	let detailsState = $state<DetailsState>('loading');
	let tracking = $state<TrackingDetailsResponse | null>(null);
	let detailsError = $state<string | null>(null);
	let detailsErrorStatus = $state<number | undefined>(undefined);
	let notFound = $state(false);
	let identity = $state<RequesterIdentity | null>(null);
	let isExportingPdf = $state(false);
	let unreadCount = $state(0);
	let conversationUnread = $state(0);
	const conversationBadgeCount = $derived(
		Math.max(conversationUnread, notificationState.unreadConversationCount(protocol))
	);
	let relatedItems = $state<DuplicateAlertItem[]>([]);
	let relatedRequestVersion = 0;
	let isRefreshingDetails = $state(false);
	let requiresRevalidation = $state(false);
	let refreshError = $state<string | null>(null);

	type RequestConfirmation = { view: TrackingView } & (
		{ action: 'cancel'; cancelCycleRef?: string } | { action: 'reopen'; closureRef: string }
	);
	let confirmation = $state.raw<RequestConfirmation | null>(null);
	let isSubmitting = $state(false);
	let operationError = $state<string | null>(null);
	let heading = $state<HTMLHeadingElement>();

	type TrackingTabId = 'solicitacao' | 'pendencias' | 'conversa';
	let activeTab = $state<TrackingTabId>('solicitacao');

	let isEditMode = $state(false);
	let draft = $state<RequesterEditDraft | null>(null);
	let errors = $state<Record<string, string>>({});
	let isSaving = $state(false);
	let saveError = $state<string | null>(null);
	let saveSuccess = $state<string | null>(null);
	const SAVE_SUCCESS_TIMEOUT_MS = 5000;
	let saveSuccessTimer: ReturnType<typeof setTimeout> | undefined;
	let showDiscardModal = $state(false);
	let editButton = $state<HTMLButtonElement | null>(null);
	let discardDialog = $state<HTMLDivElement | null>(null);
	let discardReturnFocus: HTMLElement | null = null;

	function clearSaveSuccess(): void {
		if (saveSuccessTimer !== undefined) {
			clearTimeout(saveSuccessTimer);
			saveSuccessTimer = undefined;
		}
		saveSuccess = null;
	}

	function showSaveSuccess(): string {
		clearSaveSuccess();
		const message = 'Alterações salvas com sucesso.';
		saveSuccess = message;
		saveSuccessTimer = setTimeout(() => {
			saveSuccess = null;
			saveSuccessTimer = undefined;
		}, SAVE_SUCCESS_TIMEOUT_MS);
		return message;
	}

	function isCurrentView(candidate: TrackingView): boolean {
		return (
			view === candidate &&
			candidate.protocol === protocol &&
			candidate.viewer === viewer &&
			candidate.viaSession === viaSession
		);
	}

	const details = $derived(
		view && isCurrentView(view) && tracking?.details.protocol === protocol ? tracking.details : null
	);
	const reopenRef = $derived(
		!!user &&
			viaSession &&
			details &&
			tracking?.mode === 'authenticated' &&
			tracking.details.canReopen === true &&
			typeof tracking.details.closureRef === 'string'
			? tracking.details.closureRef
			: null
	);
	const canReopen = $derived(
		!!reopenRef && detailsState === 'loaded' && !isRefreshingDetails && !requiresRevalidation
	);
	const cancelCycleRef = $derived(
		details && tracking?.mode === 'authenticated' ? tracking.details.cancelCycleRef : undefined
	);
	const canCancel = $derived(
		!!user &&
			viaSession &&
			!!details &&
			tracking?.mode === 'authenticated' &&
			tracking.details.canCancel === true &&
			detailsState === 'loaded' &&
			!isRefreshingDetails &&
			!requiresRevalidation
	);
	const detailsMode = $derived(tracking?.mode ?? null);
	const canExportPdf = $derived(
		detailsMode === 'authenticated'
			? canExportRequesterPdf(user)
			: detailsMode === 'public' && identity !== null
	);
	const authenticatedDetails = $derived.by(() => {
		if (details && detailsMode === 'authenticated' && 'operational' in details) return details;
		return null;
	});
	// Mesma detecção usada em `handleCancel` — reuso, sem regra nova.
	const hasUnsavedChanges = $derived(
		draft !== null &&
			authenticatedDetails !== null &&
			isRequesterDraftDirty(draft, authenticatedDetails)
	);
	const canEditRequester = $derived(
		detailsState === 'loaded' &&
			!isRefreshingDetails &&
			!requiresRevalidation &&
			detailsMode === 'authenticated' &&
			authenticatedDetails?.canEdit === true &&
			!isEditMode
	);
	const prazoDesejado = $derived(
		tracking && isAuthenticatedDetails(tracking)
			? formatDate(tracking.details.operational.desiredDeadline)
			: details && 'impacts' in details
				? formatDate(details.impacts.desiredDeadline)
				: '---'
	);

	const badgeLabel = $derived(
		details && isClosingStatus(details.status, statuses)
			? 'SOLICITAÇÃO ENCERRADA'
			: 'SOLICITAÇÃO ATIVA'
	);

	const tabLabelId = $derived(`tracking-tab-${activeTab}`);

	function resetRelatedItems(): void {
		// Invalida respostas antigas ao trocar a identidade ou recarregar a página.
		relatedRequestVersion += 1;
		relatedItems = [];
	}

	async function loadDetails(current: TrackingView, silent = false): Promise<void> {
		if (!isCurrentView(current)) return;
		resetRelatedItems();
		const requesterIdentity = identity;
		if (!current.viaSession && !requesterIdentity) return;

		const version = ++detailsVersion;
		isRefreshingDetails = silent;
		refreshError = null;
		if (!silent) {
			detailsState = 'loading';
			detailsError = null;
			detailsErrorStatus = undefined;
			notFound = false;
		}

		const result =
			requesterIdentity && !current.viaSession
				? await getPublicTracking(current.protocol, requesterIdentity)
				: await getSessionTracking(current.protocol);
		if (!isCurrentView(current) || version !== detailsVersion) return;

		isRefreshingDetails = false;
		if (!result.ok) {
			if (handleTrackingAccessError(current, result.error.status, result.error.message)) return;
			if (silent) {
				if (requiresRevalidation) refreshError = result.error.message;
			} else {
				detailsState = 'error';
				accessState = 'error';
				detailsError = result.error.message;
				detailsErrorStatus = result.error.status;
			}
			return;
		}

		if (result.data.details.protocol !== current.protocol) {
			handleTrackingAccessError(current, 404, 'Solicitação não encontrada.');
			return;
		}

		tracking = result.data;
		detailsState = 'loaded';
		accessState = 'authorized';
		requiresRevalidation = false;
		if (
			(confirmation?.action === 'reopen' && reopenRef !== confirmation.closureRef) ||
			(confirmation?.action === 'cancel' &&
				(!canCancel || confirmation.cancelCycleRef !== cancelCycleRef))
		)
			confirmation = null;
		void refreshUnread(current, version);
		// Não aguarda a consulta de duplicidades: o acompanhamento já está disponível.
		void refreshRelatedItems(requesterIdentity);
	}

	async function refreshRelatedItems(verifiedIdentity: RequesterIdentity | null): Promise<void> {
		const currentVersion = ++relatedRequestVersion;
		const items = await getRelatedTrackingRequests(protocol, verifiedIdentity);
		if (currentVersion !== relatedRequestVersion || accessState !== 'authorized') return;
		relatedItems = items;
	}

	async function refreshUnread(current: TrackingView, version: number): Promise<void> {
		const result = await getPendingItems(current.protocol, current.viaSession ? null : identity);
		if (!isCurrentView(current) || version !== detailsVersion) return;
		if (!result.ok) {
			if (result.error.status === 401 && !current.viaSession) {
				handleTrackingAccessError(current, 401, result.error.message);
			}
			return;
		}
		unreadCount = countUnreadRequesterItems(result.data.items);
	}

	function handleVerified(current: TrackingView, verified: { name: string; email: string }): void {
		if (!isCurrentView(current)) return;
		identity = saveRequesterIdentity({ protocol: current.protocol, ...verified });
		accessState = 'validating';
		void loadDetails(current);
	}

	function handleTrackingAccessError(
		current: TrackingView,
		status: number | undefined,
		message: string
	): boolean {
		if (status !== 401 && status !== 403 && status !== 404) return false;
		// Trocar a instância invalida também interações ainda em voo no mesmo protocolo.
		view = { ...current };
		clearRequesterIdentity();
		identity = null;
		tracking = null;
		confirmation = null;
		isSubmitting = false;
		isRefreshingDetails = false;
		requiresRevalidation = false;
		refreshError = null;
		unreadCount = 0;
		resetRelatedItems();
		notFound = status === 404;
		detailsError = message;
		detailsErrorStatus = status;
		if (status === 401 && !current.viaSession) {
			accessState = 'validation-required';
			detailsState = 'empty';
			toastState.add('Valide seus dados para acompanhar esta solicitação.', 'error');
		} else {
			accessState = notFound ? 'invalid' : 'error';
			detailsState = notFound ? 'empty' : 'error';
		}
		return true;
	}
	async function handleExportPdf(current: TrackingView): Promise<void> {
		if (isExportingPdf || !canExportPdf || !isCurrentView(current) || !details) {
			return;
		}

		isExportingPdf = true;

		try {
			const result = await exportRequesterRequestPdf(
				current.protocol,
				detailsMode === 'public' ? identity : null
			);

			if (!isCurrentView(current)) return;

			if (!result.ok) {
				if (
					result.error.status === 401 &&
					!current.viaSession &&
					handleTrackingAccessError(current, 401, result.error.message)
				) {
					return;
				}

				toastState.add(result.error.message, 'error');
				return;
			}

			startDownload(result.data.blob, result.data.filename);
		} finally {
			isExportingPdf = false;
		}
	}
	function openOperation(action: RequestConfirmation['action']) {
		if (!view || isSubmitting) return;
		if (action === 'cancel' && canCancel) confirmation = { view, action, cancelCycleRef };
		else if (action === 'reopen' && canReopen && reopenRef)
			confirmation = { view, action, closureRef: reopenRef };
		operationError = null;
	}

	function closeOperation(target: RequestConfirmation) {
		if (!isSubmitting && confirmation === target) confirmation = null;
	}

	async function confirmOperation(target: RequestConfirmation, justification: string) {
		const current = target.view;
		if (
			isSubmitting ||
			confirmation !== target ||
			!isCurrentView(current) ||
			(target.action === 'reopen' && (!canReopen || reopenRef !== target.closureRef)) ||
			(target.action === 'cancel' && (!canCancel || target.cancelCycleRef !== cancelCycleRef)) ||
			!justification ||
			justification.length > MAX_REQUEST_JUSTIFICATION_LENGTH
		)
			return;

		isSubmitting = true;
		operationError = null;
		try {
			const result =
				target.action === 'reopen'
					? await reopenRequest(current.protocol, { justification, closureRef: target.closureRef })
					: await cancelRequest(current.protocol, justification, target.cancelCycleRef);
			if (!isCurrentView(current)) return;

			if (!result.ok) {
				const { status, code, message } = result.error;
				if (handleTrackingAccessError(current, status, message)) return;
				if (status === 422 && code !== 'rf07_not_eligible') {
					operationError = message;
					return;
				}
				confirmation = null;
				requiresRevalidation = true;
				toastState.add(
					status === 409 || code === 'rf07_not_eligible'
						? target.action === 'reopen'
							? 'O encerramento mudou. Confira os dados atualizados antes de confirmar novamente.'
							: 'A situação mudou. Confira os dados atualizados antes de confirmar novamente.'
						: 'Não foi possível confirmar a operação. Consulte a situação atual antes de tentar novamente.',
					'error'
				);
			} else {
				confirmation = null;
				requiresRevalidation = true;
				if (tracking?.mode === 'authenticated') {
					tracking = {
						...tracking,
						details: {
							...tracking.details,
							status: result.data.status,
							canCancel: false,
							cancelCycleRef: undefined,
							canReopen: false,
							closureRef: undefined
						}
					};
				}
				activeTab = 'solicitacao';
				toastState.add(
					target.action === 'reopen'
						? 'Solicitação reaberta com sucesso.'
						: 'Solicitação cancelada com sucesso.',
					'success'
				);
			}
			await loadDetails(current, true);
			if (result.ok && isCurrentView(current)) {
				await tick();
				if (isCurrentView(current)) heading?.focus({ preventScroll: true });
			}
		} finally {
			if (isCurrentView(current)) isSubmitting = false;
		}
	}

	function handleDataChanged(current: TrackingView): void {
		if (isCurrentView(current) && !isSubmitting) void loadDetails(current, true);
	}

	function selectTab(tab: TrackingTabId): void {
		activeTab = tab;
	}

	function handleConversationReference(reference: ConversationReference): void {
		if (reference.type === 'pendency') {
			activeTab = 'pendencias';
			void focusPendencyItem(reference.targetId);
			return;
		}

		activeTab = 'solicitacao';
		void focusConversationSection(
			conversationSectionForReference(reference, tracking?.mode ?? null)
		);
	}

	function handleTabKeydown(event: KeyboardEvent, tab: TrackingTabId): void {
		const tabs: TrackingTabId[] = ['solicitacao', 'pendencias', 'conversa'];
		const currentIndex = tabs.indexOf(tab);

		if (currentIndex < 0) return;

		let nextIndex: number | null = null;

		if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
		else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
		else if (event.key === 'Home') nextIndex = 0;
		else if (event.key === 'End') nextIndex = tabs.length - 1;

		if (nextIndex === null) return;

		event.preventDefault();
		const nextTab = tabs[nextIndex];

		if (!nextTab) return;

		selectTab(nextTab);
		document.getElementById(`tracking-tab-${nextTab}`)?.focus();
	}

	function clearFieldErrorKeys(path: string): void {
		const suffix = 'Detail';
		const keys = path.endsWith(suffix)
			? [path, path.slice(0, -suffix.length)]
			: [path, `${path}${suffix}`];
		if (!keys.some((key) => key in errors)) return;
		const next = { ...errors };
		for (const key of keys) delete next[key];
		errors = next;
	}

	function focusFirstEditorField(): void {
		void tick().then(() => {
			document
				.querySelector<HTMLElement>('#requester-details input, #requester-details textarea')
				?.focus({ preventScroll: true });
		});
	}

	async function focusFirstInvalidField(): Promise<void> {
		await tick();
		document
			.querySelector<HTMLElement>('#requester-details [aria-invalid="true"]')
			?.focus({ preventScroll: false });
	}

	function handleEdit(): void {
		if (!canEditRequester || !authenticatedDetails || isEditMode || isSaving) return;

		draft = toRequesterEditDraft(authenticatedDetails);
		errors = {};
		saveError = null;
		clearSaveSuccess();
		activeTab = 'solicitacao';
		isEditMode = true;
		focusFirstEditorField();
	}

	function exitEditMode(): void {
		isEditMode = false;
		draft = null;
		errors = {};
		saveError = null;
		showDiscardModal = false;
		void tick().then(() => editButton?.focus({ preventScroll: true }));
	}

	function handleCancel(): void {
		if (!isEditMode || isSaving) return;

		if (draft && authenticatedDetails && isRequesterDraftDirty(draft, authenticatedDetails)) {
			discardReturnFocus =
				document.activeElement instanceof HTMLElement ? document.activeElement : null;
			saveError = null;
			showDiscardModal = true;
			return;
		}

		exitEditMode();
	}

	function keepEditing(): void {
		showDiscardModal = false;
		void tick().then(() => {
			if (discardReturnFocus?.isConnected) discardReturnFocus.focus({ preventScroll: true });
			discardReturnFocus = null;
		});
	}

	function discardChanges(): void {
		discardReturnFocus = null;
		exitEditMode();
	}

	function handleDiscardKeydown(event: KeyboardEvent): void {
		if (!showDiscardModal) return;

		if (event.key === 'Escape') {
			event.preventDefault();
			keepEditing();
			return;
		}

		if (event.key !== 'Tab' || !discardDialog) return;

		const focusable = Array.from(
			discardDialog.querySelectorAll<HTMLElement>('button:not(:disabled), [href], [tabindex]')
		).filter((element) => element.getClientRects().length > 0);
		if (focusable.length === 0) {
			event.preventDefault();
			discardDialog.focus();
			return;
		}

		const first = focusable[0];
		const last = focusable.at(-1);
		const active = document.activeElement;
		const outside = !discardDialog.contains(active);
		if (event.shiftKey && (active === first || outside)) {
			event.preventDefault();
			last?.focus();
		} else if (!event.shiftKey && (active === last || outside)) {
			event.preventDefault();
			first?.focus();
		}
	}

	function handleFieldChange(path: string, value: string): void {
		if (!draft || !isEditMode || isSaving) return;
		applyRequesterFieldChange(draft, path, value);
		clearFieldErrorKeys(path);
		saveError = null;
	}

	function handleScheduleChange(preferences: string[]): void {
		if (!draft || !isEditMode || isSaving) return;
		draft.schedulePreferences = preferences;
		const next = { ...errors };
		for (const key of Object.keys(next)) {
			if (key === 'schedulePreferences' || key.startsWith('schedulePreferences.')) {
				delete next[key];
			}
		}
		errors = next;
		saveError = null;
	}

	function handleAttachmentsChange(files: File[], error?: string): void {
		if (!draft || !isEditMode || isSaving) return;
		draft.newAttachments = files;
		const next = { ...errors };
		if (error) {
			next.attachments = error;
		} else {
			delete next.attachments;
		}
		errors = next;
		saveError = null;
	}

	function handleAttachmentRemovalChange(attachmentIds: string[]): void {
		if (!draft || !isEditMode || isSaving) return;
		draft.removeAttachmentIds = attachmentIds;
		const next = { ...errors };
		delete next.attachments;
		errors = next;
		saveError = null;
	}

	function handleFieldBlur(path: string): void {
		if (!draft || !authenticatedDetails || !isEditMode || isSaving) return;

		const fieldErrors = validateRequesterEditField(
			draft,
			path,
			authenticatedDetails.operational.desiredDeadline
		);
		const suffix = 'Detail';
		const keys = path.endsWith(suffix)
			? [path, path.slice(0, -suffix.length)]
			: [path, `${path}${suffix}`];
		const next = { ...errors };
		for (const key of keys) delete next[key];
		Object.assign(next, fieldErrors);
		errors = next;
	}

	async function handleSave(): Promise<void> {
		if (!draft || !authenticatedDetails || !isEditMode || isSaving || !view) return;
		const current = view;

		const validation = validateRequesterEditDraft(
			draft,
			authenticatedDetails.operational.desiredDeadline
		);
		document
			.querySelectorAll<HTMLInputElement>('#requester-details input[type="datetime-local"]')
			.forEach((input, index) => {
				if (input.validity.badInput) {
					validation[`schedulePreferences.${index}`] =
						'Data e hora inválidas. Use o formato DD/MM/AAAA HH:MM';
				}
			});
		errors = validation;
		if (Object.keys(validation).length > 0) {
			saveError = 'Verifique os campos destacados antes de salvar.';
			await focusFirstInvalidField();
			return;
		}

		isSaving = true;
		saveError = null;
		clearSaveSuccess();

		try {
			const result = await updateRequesterRequest(
				protocol,
				toRequesterUpdatePayload(draft, authenticatedDetails),
				undefined,
				draft.newAttachments ?? []
			);
			if (!isCurrentView(current)) return;

			if (!result.ok) {
				if (result.error.fields) {
					errors = result.error.fields;
					if (Object.keys(errors).length > 0) {
						await focusFirstInvalidField();
					}
				}
				const message = result.error.message || 'Não foi possível salvar as alterações.';
				saveError = message;
				toastState.add(message, 'error');
				return;
			}

			exitEditMode();
			const successMessage = showSaveSuccess();
			toastState.add(successMessage, 'success');
			await loadDetails(current, true);
			if (!isCurrentView(current)) return;
			await tick();
			if (isCurrentView(current)) editButton?.focus({ preventScroll: true });
		} catch {
			if (isCurrentView(current)) {
				const message = 'Não foi possível salvar as alterações. Tente novamente.';
				saveError = message;
				toastState.add(message, 'error');
			}
		} finally {
			if (isCurrentView(current)) isSaving = false;
		}
	}

	$effect(() => {
		if (!showDiscardModal) return;

		document.getElementById(`${discardId}-continue`)?.focus();
		const previousOverflow = document.body.style.overflow;
		document.body.style.overflow = 'hidden';

		return () => {
			document.body.style.overflow = previousOverflow;
		};
	});

	$effect(() => {
		const current = { protocol, viewer, viaSession };
		untrack(() => {
			if (view?.protocol !== current.protocol) {
				if (view) clearRequesterIdentity();
			}
			view = current;
			tracking = null;
			confirmation = null;
			operationError = null;
			isSubmitting = false;
			isRefreshingDetails = false;
			requiresRevalidation = false;
			refreshError = null;
			notFound = false;
			detailsError = null;
			detailsErrorStatus = undefined;
			unreadCount = 0;
			conversationUnread = 0;
			activeTab = page.url.searchParams.get('aba') === 'conversa' ? 'conversa' : 'solicitacao';
			isEditMode = false;
			draft = null;
			errors = {};
			isSaving = false;
			saveError = null;
			clearSaveSuccess();
			showDiscardModal = false;
			discardReturnFocus = null;
			identity = current.viaSession ? null : loadRequesterIdentity(current.protocol);
			const mustValidate = !current.viaSession && !identity;
			accessState = mustValidate ? 'validation-required' : 'checking';
			detailsState = mustValidate ? 'empty' : 'loading';
			if (!mustValidate) void loadDetails(current);
		});
	});

	// Navegação vinda de uma notificação da Conversa (`?aba=conversa`) sem
	// remontar a página; a URL não é a fonte de verdade das abas depois disso.
	$effect(() => {
		if (page.url.searchParams.get('aba') === 'conversa') {
			activeTab = 'conversa';
		}
	});

	onDestroy(() => {
		clearSaveSuccess();
		resetRelatedItems();
		view = null;
		// A identidade pública morre com a página (saída/troca de protocolo).
		clearRequesterIdentity();
	});
</script>

<svelte:head>
	<title>Acompanhar {protocol ?? ''} - {data.portalConfig.platformName}</title>
</svelte:head>

<main class="content-container tracking-container">
	{#if notFound}
		<NotFoundState
			title="Solicitação não encontrada"
			message={`Não encontramos nenhuma solicitação cadastrada com o protocolo "${protocol ?? ''}".`}
			hint="Verifique o número digitado e tente novamente."
		/>
	{:else if accessState === 'validation-required' && view}
		{#key view}
			{@const current = view}
			<PublicValidationForm
				{protocol}
				onVerified={(verified) => handleVerified(current, verified)}
			/>
		{/key}
	{:else if accessState === 'validating' || accessState === 'checking' || detailsState === 'loading'}
		<div class="load-state" role="status" aria-live="polite">
			<p>Carregando solicitação…</p>
		</div>
	{:else if detailsState === 'error'}
		<div class="error-state" role="alert">
			{#if detailsErrorStatus === 403}
				<p>Seu perfil não tem permissão para acompanhar esta solicitação.</p>
			{:else}
				<p>{detailsError}</p>
				<button type="button" class="btn-retry" onclick={() => view && void loadDetails(view)}>
					Tentar novamente
				</button>
			{/if}
		</div>
	{:else if details && detailsMode && view}
		{@const current = view}
		{@const statusStyle = statusThemeVars(details.status, statuses)}
		<div class="tracking-page">
			<div class="tracking-header" id="tracking-header">
				<div class="header-left">
					<span class="badge-active">{badgeLabel}</span>
					<h1 bind:this={heading} tabindex="-1">{details.demand.title}</h1>
					<span class="protocol-code">{details.protocol}</span>
				</div>
				<div
					class="right-status"
					class:has-actions={canEditRequester || canCancel || canReopen || canExportPdf}
					class:has-cancel={canCancel}
				>
					<span
						class="status-pill"
						style:background-color={statusStyle.bg}
						style:color={statusStyle.color}
						style:border={`1px solid ${statusStyle.border}`}
					>
						{details.status}
					</span>

					{#if canEditRequester || canCancel || canReopen || canExportPdf}
						<div class="header-actions">
							{#if canExportPdf}
								<ExportPdfButton
									loading={isExportingPdf}
									onExport={() => void handleExportPdf(current)}
								/>
							{/if}
							{#if canEditRequester}
								<button
									type="button"
									bind:this={editButton}
									class="edit-header-trigger"
									title="Editar informações da solicitação"
									disabled={isSaving}
									onclick={handleEdit}
								>
									<Icon iconName="edit" iconSize="sm" />
									<span>Editar</span>
								</button>
							{/if}
							{#if canCancel}
								<Button
									variant="outline-neutral"
									class="cancel-trigger"
									onclick={() => openOperation('cancel')}
									disabled={isSubmitting}
								>
									<Icon iconName="block" iconSize="sm" />
									Cancelar solicitação
								</Button>
							{/if}
							{#if canReopen}
								<Button
									variant="outline"
									onclick={() => openOperation('reopen')}
									disabled={isSubmitting}
								>
									Reabrir solicitação
								</Button>
							{/if}
						</div>
					{/if}
				</div>
			</div>

			{#if refreshError}
				<div class="reopen-refresh-error" role="alert">
					<p>{refreshError}</p>
					<Button variant="outline" onclick={() => void loadDetails(current, true)}>
						Atualizar acompanhamento
					</Button>
				</div>
			{/if}

			<hr class="divider" />

			<div class="metadata-row" id="tracking-metadata">
				<div class="meta-item">
					<div class="meta-header">
						<Icon iconName="manageUsers" iconSize="sm" />
						<span class="meta-label">SOLICITANTE</span>
					</div>
					<span class="meta-value">{details.requester.fullName}</span>
				</div>
				<div class="meta-item">
					<div class="meta-header">
						<Icon iconName="calendarCheck" iconSize="sm" />
						<span class="meta-label">DATA DE ABERTURA</span>
					</div>
					<span class="meta-value">{formatDate(details.openedAt)}</span>
				</div>
				<div class="meta-item">
					<div class="meta-header">
						<Icon iconName="calendarCheck" iconSize="sm" />
						<span class="meta-label">PRAZO DESEJADO</span>
					</div>
					<span class="meta-value">{prazoDesejado}</span>
				</div>
				<div class="meta-item">
					<div class="meta-header">
						<Icon iconName="history" iconSize="sm" />
						<span class="meta-label">ÚLTIMA ATUALIZAÇÃO</span>
					</div>
					<span class="meta-value">{formatDateTime(details.lastUpdate)}</span>
				</div>
			</div>

			{#if details.meeting}
				<div class="meeting-card" id="tracking-meeting">
					<div class="meeting-left">
						<div class="icon-square">
							<Icon iconName="calendarCheck" iconSize="md" />
						</div>
						<div class="meeting-details">
							<span class="meeting-label">REUNIÃO DE ALINHAMENTO</span>
							<span class="meeting-time">{formatDateTime(details.meeting.scheduledFor)}</span>
						</div>
					</div>
					{#if details.meeting.link}
						<a
							href={details.meeting.link}
							target="_blank"
							rel="external noopener noreferrer"
							class="btn-join"
						>
							<Icon iconName="arrowForward" iconSize="sm" />
							<span>Entrar na reunião</span>
						</a>
					{:else}
						<button
							class="btn-join disabled"
							disabled
							title="O link para esta reunião ainda não foi disponibilizado"
						>
							<Icon iconName="block" iconSize="sm" />
							<span>Link indisponível</span>
							<span class="sr-only"
								>: o link será disponibilizado após o agendamento da reunião</span
							>
						</button>
					{/if}
				</div>
			{/if}

			<div class="tabs-bar" role="tablist" aria-label="Abas do acompanhamento">
				<button
					type="button"
					role="tab"
					id="tracking-tab-solicitacao"
					aria-selected={activeTab === 'solicitacao'}
					aria-controls="tracking-panel"
					class={['tab-item', { active: activeTab === 'solicitacao' }]}
					tabindex={activeTab === 'solicitacao' ? 0 : -1}
					onclick={() => selectTab('solicitacao')}
					onkeydown={(event) => handleTabKeydown(event, 'solicitacao')}
				>
					<Icon iconName="description" iconSize="sm" />
					<span>Solicitação</span>
				</button>
				<button
					type="button"
					role="tab"
					id="tracking-tab-pendencias"
					aria-selected={activeTab === 'pendencias'}
					aria-controls="tracking-panel"
					class={['tab-item', { active: activeTab === 'pendencias' }]}
					tabindex={activeTab === 'pendencias' ? 0 : -1}
					onclick={() => selectTab('pendencias')}
					onkeydown={(event) => handleTabKeydown(event, 'pendencias')}
				>
					<Icon iconName="pending" iconSize="sm" />
					<span>Pendências</span>
					{#if unreadCount > 0}
						<span class="tab-badge" aria-label={`${unreadCount} pendências aguardando resposta`}>
							{unreadCount}
						</span>
					{/if}
				</button>
				<button
					type="button"
					role="tab"
					id="tracking-tab-conversa"
					aria-selected={activeTab === 'conversa'}
					aria-controls="tracking-panel"
					class={['tab-item', { active: activeTab === 'conversa' }]}
					tabindex={activeTab === 'conversa' ? 0 : -1}
					onclick={() => selectTab('conversa')}
					onkeydown={(event) => handleTabKeydown(event, 'conversa')}
				>
					<Icon iconName="chat" iconSize="sm" />
					<span>Conversa</span>
					{#if conversationBadgeCount > 0}
						<span class="tab-badge" aria-label={`${conversationBadgeCount} mensagens não lidas`}>
							{conversationBadgeCount}
						</span>
					{/if}
				</button>
			</div>

			{#if saveError && (!isEditMode || activeTab !== 'solicitacao')}
				<p class="save-feedback save-error" role="alert">{saveError}</p>
			{/if}
			{#if saveSuccess && !isEditMode}
				<p class="save-feedback save-success" role="status">{saveSuccess}</p>
			{/if}

			<div id="tracking-panel" role="tabpanel" aria-labelledby={tabLabelId}>
				{#if activeTab === 'solicitacao'}
					<RequesterDetails
						{details}
						mode={detailsMode}
						identity={viaSession ? null : identity}
						{isEditMode}
						{draft}
						{errors}
						onFieldChange={handleFieldChange}
						onFieldBlur={handleFieldBlur}
						onScheduleChange={handleScheduleChange}
						onAttachmentsChange={handleAttachmentsChange}
						onAttachmentRemovalChange={handleAttachmentRemovalChange}
						onSave={() => void handleSave()}
						onCancel={handleCancel}
						{isSaving}
						{hasUnsavedChanges}
						{saveError}
					/>
					<RelatedTrackingRequests relatedRequests={relatedItems} />
				{:else if activeTab === 'pendencias'}
					<RequesterPendencies
						{protocol}
						identity={viaSession ? null : identity}
						onUnauthorized={() => {
							if (isCurrentView(current)) {
								handleTrackingAccessError(current, 401, 'Sua sessão expirou.');
							}
						}}
						onUnreadChange={(count) => {
							if (isCurrentView(current)) unreadCount = count;
						}}
						onDataChanged={() => handleDataChanged(current)}
					/>
				{:else}
					<ConversationPanel
						{protocol}
						mode="tracking"
						identity={viaSession ? null : identity}
						viewerId={user?.id ?? 'anonymous'}
						isRequester={true}
						canWrite={false}
						canReply={viaSession ? has('conversation:reply', user) : Boolean(identity)}
						canModerate={false}
						canMarkRead={viaSession}
						canManageMessages={viaSession}
						enableRealtime={viaSession}
						enablePolling={!viaSession}
						onUnreadChange={(count) => {
							if (isCurrentView(current)) conversationUnread = count;
						}}
						onReferenceClick={handleConversationReference}
					/>
				{/if}
			</div>
		</div>
	{/if}
</main>

{#if confirmation && isCurrentView(confirmation.view)}
	{#key confirmation}
		{@const target = confirmation}
		<RequestOperationModal
			protocol={target.view.protocol}
			action={target.action}
			submitting={isSubmitting}
			serverError={operationError}
			onclose={() => closeOperation(target)}
			onsubmit={(justification) => void confirmOperation(target, justification)}
			onedit={() => {
				if (confirmation === target) operationError = null;
			}}
		/>
	{/key}
{/if}

<svelte:window onkeydown={handleDiscardKeydown} />

{#if showDiscardModal}
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<div class="discard-overlay" role="presentation" onclick={keepEditing}>
		<div
			bind:this={discardDialog}
			class="discard-dialog"
			role="alertdialog"
			aria-modal="true"
			aria-labelledby={`${discardId}-title`}
			aria-describedby={`${discardId}-description`}
			tabindex="-1"
			onclick={(event) => event.stopPropagation()}
		>
			<h2 id={`${discardId}-title`}>Descartar alterações?</h2>
			<p id={`${discardId}-description`}>
				Há alterações não salvas. Deseja descartá-las e sair do modo de edição?
			</p>
			<div class="discard-actions">
				<Button id={`${discardId}-continue`} variant="outline-neutral" onclick={keepEditing}>
					Continuar editando
				</Button>
				<Button id={`${discardId}-discard`} class="discard-confirm" onclick={discardChanges}>
					Descartar alterações
				</Button>
			</div>
		</div>
	</div>
{/if}

<style>
	.right-status {
		--status-inline-padding: 14px;
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: var(--spacing-sm);
		max-width: 100%;
	}

	.header-actions {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--spacing-sm);
		flex-wrap: wrap;
	}

	.right-status :global(.edit-header-trigger) {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		padding: 8px 14px;
		background: transparent;
		color: var(--secondary-color);
		border: 1px solid transparent;
		border-radius: var(--radius-sm);
		cursor: pointer;
		white-space: nowrap;
		transition:
			background 150ms ease,
			color 150ms ease;
		font-family: var(--font-inter);
		font-size: 13px;
		font-weight: 600;
	}

	.right-status :global(.edit-header-trigger:hover:not(:disabled)) {
		background: var(--background-color);
	}

	.right-status :global(.edit-header-trigger:focus-visible) {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.right-status :global(.edit-header-trigger:disabled) {
		cursor: not-allowed;
		opacity: 0.6;
	}

	.right-status :global(.cancel-trigger) {
		padding-inline: var(--status-inline-padding);
		justify-content: flex-end;
		text-align: right;
		background: transparent;
		border-color: transparent;
		border-radius: var(--radius-md);
		color: color-mix(in srgb, var(--status-red) 65%, var(--text-color-primary));
		font: var(--label);
	}

	.right-status :global(.cancel-trigger:hover:not(:disabled)) {
		background: var(--status-red-bg);
		opacity: 1;
	}

	.reopen-refresh-error {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--spacing-sm);
		margin-top: var(--spacing-md);
	}

	.reopen-refresh-error p {
		margin: 0;
	}

	.tracking-container :global(.not-found-card),
	.tracking-container :global(.validation-card) {
		margin-top: 0;
	}

	.load-state {
		background: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-sm);
		padding: var(--spacing-lg);
		text-align: center;
		box-shadow: var(--regular-shadow);
		font-family: var(--font-inter);
		color: var(--gray);
	}

	.error-state {
		background: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-sm);
		padding: var(--spacing-lg);
		text-align: center;
		box-shadow: var(--regular-shadow);
		color: var(--status-red);
	}

	.error-state p {
		margin-bottom: var(--spacing-md);
		font: var(--paragrafo);
		color: var(--status-red);
	}

	.btn-retry {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 8px 16px;
		background: var(--primary-color);
		color: var(--on-primary);
		border: none;
		border-radius: var(--radius-sm);
		font: var(--button);
		cursor: pointer;
		transition: var(--transition-default);
	}

	.btn-retry:hover {
		background: var(--secondary-color);
	}

	.tracking-page {
		background: var(--white);
		border-radius: var(--radius-sm);
		padding: var(--spacing-lg);
		box-shadow: var(--regular-shadow);
		border: var(--border-default);
		word-break: break-word;
		display: flex;
		flex-direction: column;
		gap: var(--spacing-lg);
	}

	.tracking-header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: var(--spacing-md);
	}

	.badge-active {
		display: inline-block;
		font-size: 11px;
		font-weight: 700;
		color: var(--secondary-color);
		background: var(--tint);
		padding: 3px 10px;
		border-radius: var(--radius-md);
		margin-bottom: var(--spacing-sm);
		letter-spacing: 0.03em;
		font-family: var(--font-inter);
	}

	.header-left h1 {
		margin: 4px 0;
		font-size: 20px;
		font-weight: 700;
		color: var(--heading-color);
		line-height: 1.3;
		font-family: var(--font-montserrat);
	}

	.protocol-code {
		font-size: 14px;
		font-weight: 500;
		color: var(--gray);
		font-family: var(--font-inter);
	}

	.status-pill {
		padding: 6px var(--status-inline-padding);
		border-radius: var(--radius-md);
		font-size: 13px;
		font-weight: 600;
		display: inline-block;
		white-space: nowrap;
		font-family: var(--font-inter);
	}

	.divider {
		border: none;
		border-top: var(--border-default);
		margin: 0;
	}

	.metadata-row {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: var(--spacing-md);
	}

	.meta-header {
		display: flex;
		align-items: center;
		gap: 6px;
		margin-bottom: 6px;
		color: var(--gray);
	}

	.meta-label {
		font-size: 11px;
		font-weight: 700;
		color: var(--gray);
		letter-spacing: 0.03em;
		font-family: var(--font-inter);
	}

	.meta-value {
		display: block;
		font-weight: 700;
		font-size: 14px;
		color: var(--black);
		line-height: 1.3;
		font-family: var(--font-inter);
	}

	.meeting-card {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: var(--spacing-md);
		padding: var(--spacing-md);
		background: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-sm);
	}

	.meeting-left {
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.icon-square {
		width: 40px;
		height: 40px;
		background: var(--secondary-color);
		color: var(--on-primary);
		border-radius: var(--radius-sm);
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
	}

	.meeting-details {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.meeting-label {
		font-size: 11px;
		font-weight: 700;
		color: var(--gray);
		letter-spacing: 0.03em;
		font-family: var(--font-inter);
	}

	.meeting-time {
		font-size: 15px;
		font-weight: 700;
		color: var(--black);
		font-family: var(--font-inter);
	}

	.btn-join {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: 10px 18px;
		background: var(--secondary-color);
		color: var(--on-primary);
		border-radius: var(--radius-sm);
		text-decoration: none;
		font-weight: 600;
		font-size: 14px;
		border: none;
		white-space: nowrap;
		font-family: var(--font-inter);
		cursor: pointer;
	}

	.btn-join.disabled {
		background: var(--gray);
		opacity: 0.6;
		cursor: not-allowed;
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}

	.tabs-bar {
		display: flex;
		align-items: center;
		gap: 4px;
		flex-wrap: wrap;
		border-bottom: 1px solid var(--white-gray);
		padding-bottom: 12px;
	}

	.tab-item {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 8px 14px;
		border-radius: var(--radius-sm);
		border: 1px solid transparent;
		background: transparent;
		color: var(--secondary-color);
		font-family: var(--font-inter);
		font-size: 13px;
		font-weight: 600;
		cursor: pointer;
		white-space: nowrap;
		transition:
			background 150ms ease,
			color 150ms ease;
	}

	.tab-item:hover {
		background: var(--background-color);
	}

	.tab-item:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.tab-item.active {
		background: var(--primary-color);
		color: var(--on-primary);
		border-color: var(--primary-color);
	}

	.tab-item:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}

	.tab-item:disabled:hover {
		background: transparent;
	}

	.save-feedback {
		margin: 0;
		padding: 10px 14px;
		border-radius: var(--radius-sm);
		font-family: var(--font-inter);
		font-size: 13px;
		font-weight: 600;
	}

	.save-error {
		background-color: var(--status-red-bg);
		color: var(--status-red);
	}

	.save-success {
		background-color: var(--status-green-bg);
		color: var(--status-green);
	}

	.discard-overlay {
		position: fixed;
		inset: 0;
		z-index: 80;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: var(--spacing-md);
		background-color: rgba(15, 26, 42, 0.55);
	}

	.discard-dialog {
		width: 100%;
		max-width: 440px;
		padding: var(--spacing-lg);
		background-color: var(--white);
		border-radius: var(--radius-md);
		box-shadow: var(--regular-shadow);
	}

	.discard-dialog h2 {
		margin: 0 0 var(--spacing-sm);
		font: var(--h3);
		color: var(--heading-color);
	}

	.discard-dialog p {
		margin: 0;
		font: var(--paragrafo);
		color: var(--text-color-primary);
	}

	.discard-actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--spacing-sm);
		margin-top: var(--spacing-lg);
	}

	.discard-actions :global(.discard-confirm) {
		background: color-mix(in srgb, var(--status-red) 65%, var(--rich-black));
		border-color: transparent;
		color: var(--on-dark);
	}

	.tab-badge {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 20px;
		height: 20px;
		padding: 0 6px;
		border-radius: 999px;
		background: var(--status-yellow);
		color: var(--white);
		font-size: 11px;
		font-weight: 700;
	}

	.tab-item.active .tab-badge {
		background: var(--white);
		color: var(--primary-color);
	}

	@media (max-width: 768px) {
		.metadata-row {
			grid-template-columns: repeat(2, 1fr);
		}
	}

	@media (max-width: 640px) {
		.tracking-page {
			padding: var(--spacing-md);
		}

		.tracking-header {
			flex-direction: column;
		}

		.right-status {
			align-items: flex-start;
		}

		.right-status.has-actions {
			align-self: flex-end;
			align-items: flex-end;
		}

		.metadata-row {
			grid-template-columns: 1fr;
		}

		.meeting-card {
			flex-direction: column;
			align-items: stretch;
		}

		.btn-join {
			width: 100%;
		}

		.tab-item {
			padding: 6px 10px;
			font-size: 12px;
		}
	}
</style>
