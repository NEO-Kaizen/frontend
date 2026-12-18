<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { onDestroy, onMount, tick } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { fade, fly } from 'svelte/transition';
	import Button from '$lib/components/Button.svelte';
	import ExportPdfButton from '$lib/components/ExportPdfButton.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import {
		can,
		canAccessCurrentResponsible,
		canAccessResponsible
	} from '$lib/utils/permission-checks';
	import {
		canAccessConversation,
		canExportInternalPdf,
		canWriteConversation
	} from '$lib/services/access.service';
	import { getInternalNotes } from '$lib/services/internal-note.service';
	import { exportInternalRequestPdf } from '$lib/services/request-pdf.service';
	import {
		buildCreatePendingItemsPayload,
		findOpenBatch,
		listPendencies,
		requestFieldChange,
		toPendingBatches
	} from '$lib/services/pendency.service';
	import { updateInternalRequest } from '$lib/services/request.service';
	import { notificationState } from '$lib/states/notification.svelte';
	import { toastState } from '$lib/states/toast.svelte';
	import { notifyError } from '$lib/utils/feedback';
	import { startDownload } from '$lib/utils/download';
	import type {
		InternalNotesResponse,
		MappingHistoryEntry,
		TimelineItem,
		TimelineNote,
		TriageHistoryEntry
	} from '$lib/types/internal-note';
	import type { ListPendenciesResponse, PendingBatch } from '$lib/types/pendency';
	import type { ConversationReference } from '$lib/types/conversation';
	import type { InternalRequestDetail } from '$lib/types/request';
	import type { Result } from '$lib/types/result';
	import type { IconName } from '$lib/types/icons';
	import {
		adminConversationSectionForReference,
		focusConversationSection,
		focusPendencyItem
	} from '$lib/utils/conversation-navigation';
	import { resolveConversationResponsibleId } from '$lib/services/conversation-access.service';
	import ConversationPanel from '$lib/components/conversation/ConversationPanel.svelte';
	import InternalNotesSection from './InternalNotesSection.svelte';
	import ConversationHistory from './conversation/ConversationHistory.svelte';
	import MappingSection from './mapping/MappingSection.svelte';
	import PendingItemsModal from './pendency/PendingItemsModal.svelte';
	import PendencyRequestModal from './pendency/PendencyRequestModal.svelte';
	import InfoSection from './solicitation-info/InfoSection.svelte';
	import StatusTimeSection from './status-time/StatusTimeSection.svelte';
	import TriageSection from './triagem/TriageSection.svelte';
	import {
		applyFieldChange,
		checkDraftDirty,
		toEditableDraft,
		toUpdatePayload,
		validateEditDraft,
		validateEditField,
		type EditableDraft
	} from './solicitation-info/edit-validation';

	interface Props {
		solicitation: InternalRequestDetail;
		internalNotes: InternalNotesResponse | null;
		internalNotesError: string | null;
		internalNotesRetryable: boolean;
		pendencies: ListPendenciesResponse | null;
		pendenciesError: string | null;
		onSaveSuccess?: (updated: InternalRequestDetail) => void;
		onSaveError?: (message: string) => void;
		isPendencyMode?: boolean;
		pendencyCount?: number;
		isPendencySaving?: boolean;
		markedFieldKeys?: ReadonlySet<string>;
		onFieldPendencyClick?: (path: string) => void;
		onFieldPendencyRemove?: (path: string) => void;
		onPendencySave?: () => void;
		onPendencyCancel?: () => void;
		onRequestFieldChange?: (draft?: { observation: string; requestAttachment: boolean }) => void;
		onTriageSuccess?: (updated: InternalRequestDetail) => void;
		onMappingSuccess?: () => void;
		onOpenCalculator?: () => void;
		/** Incrementado após mudança de Status, triagem ou mapeamento. */
		statusTimeRefreshKey?: number;
	}

	let {
		solicitation,
		internalNotes,
		internalNotesError,
		internalNotesRetryable,
		pendencies,
		pendenciesError,
		onSaveSuccess,
		onSaveError,
		isPendencyMode = false,
		pendencyCount = 0,
		isPendencySaving = false,
		markedFieldKeys = new Set<string>(),
		onFieldPendencyClick,
		onFieldPendencyRemove,
		onPendencySave,
		onPendencyCancel,
		onRequestFieldChange,
		onTriageSuccess,
		onMappingSuccess,
		onOpenCalculator,
		statusTimeRefreshKey = 0
	}: Props = $props();

	function getInitialInternalNotesState(): {
		// A página chega mais-recente-primeiro (D-N7) → invertida aqui para a
		// ordem canônica exibida (mais antigo primeiro — §8).
		items: TimelineItem[];
		nextCursor: string | null;
		unseenCount: number;
		loadError: string | null;
	} {
		return {
			items: [...(internalNotes?.items ?? [])].reverse(),
			nextCursor: internalNotes?.nextCursor ?? null,
			unseenCount: internalNotes?.unseenCount ?? 0,
			loadError: internalNotesError
		};
	}

	// A timeline é sincronizada com o server load (reativa a `invalidateAll`)
	// sem remontar a árvore: a fonte autoritativa é `internalNotes`, enquanto o
	// delta local acumula o que não existe nela — páginas antigas do scroll-up e
	// a nota recém-postada. A lista exibida é o merge deduplicado por `id`.
	const initialInternalNotesState = getInitialInternalNotesState();
	let olderItems = $state<TimelineItem[]>([]);
	let optimisticNotes = $state<TimelineNote[]>([]);
	const serverPageItems = $derived<TimelineItem[]>([...(internalNotes?.items ?? [])].reverse());
	let timelineItems = $derived.by<TimelineItem[]>(() => {
		// Servidor é autoritativo em colisões de `id` (notas numéricas e eventos
		// `audit:<n>` são únicos, então dedupe por `id` é seguro).
		const byId = new SvelteMap<string, TimelineItem>();
		for (const item of [...olderItems, ...serverPageItems, ...optimisticNotes]) {
			byId.set(item.id, item);
		}
		return [...byId.values()];
	});
	// Cursor do keyset pertence ao item mais antigo já carregado: enquanto houver
	// delta antigo, ele manda; a página inicial do load só define o cursor quando
	// não há páginas antigas prepensadas.
	let olderNextCursor = $state<string | null>(null);
	let timelineNextCursor = $derived(
		olderItems.length > 0 ? olderNextCursor : (internalNotes?.nextCursor ?? null)
	);
	// Cursor da página inicial que ancorou o delta (`olderItems`). Se a página
	// inicial muda (novo evento/nota empurra o item de borda para a página
	// seguinte), o delta perde a continuidade — é preciso reancorá-lo.
	let deltaAnchorCursor = $state<string | null>(null);
	let isReanchoring = $state(false);
	let internalNotesUnseenCountOverride = $state<number | null>(null);
	// O override local (`markThrough`) prevalece; caso contrário, o `unseenCount`
	// segue o server load (reativo a `invalidateAll`).
	const internalNotesUnseenCount = $derived(
		internalNotesUnseenCountOverride ?? internalNotes?.unseenCount ?? 0
	);
	// Históricos completos (D-N14) — não paginados, idênticos em toda página.
	// Espelhos puros do server load: `$derived` mantém a aba sincronizada após
	// `invalidateAll` (ex.: ao finalizar uma triagem) sem refetch próprio.
	const triages: TriageHistoryEntry[] = $derived(internalNotes?.triages ?? []);
	const mappings: MappingHistoryEntry[] = $derived(internalNotes?.mappings ?? []);
	const lastReopenedAt = $derived.by(() => {
		for (const item of internalNotes?.items ?? []) {
			if (item.type === 'event' && item.action === 'request.reopen') return item.occurredAt;
		}

		return null;
	});
	let internalNotesLoadError = $state<string | null>(initialInternalNotesState.loadError);

	function getInitialInternalNotesRetryable(): boolean {
		return internalNotesRetryable;
	}

	const initialNotesRetryable = getInitialInternalNotesRetryable();
	let internalNotesRetryableState = $state(initialNotesRetryable);

	// O server load pode mudar por navegação/invalidateAll; o estado local da
	// aba precisa refletir o novo erro e a nova política de retry.
	$effect(() => {
		internalNotesLoadError = internalNotesError;
		internalNotesRetryableState = internalNotesRetryable;
	});

	type SpecTabId =
		| 'informacoes'
		| 'triagem'
		| 'mapeamento'
		| 'tempo-status'
		| 'historico'
		| 'observacoes'
		| 'conversa';

	const DEFAULT_TAB_ID: SpecTabId = 'informacoes';

	type SpecTabDefinition = {
		id: SpecTabId;
		label: string;
		icon: IconName;
		enabled: boolean;
		badge?: number;
	};

	// ---- Modo de edição (issue #121) ----
	// `isEditMode` fica no topo porque a aba ativa deriva dele (edição trava
	// a aba em `informacoes` para não perder o rascunho).
	let isEditMode = $state(false);
	let isExportingPdf = $state(false);

	// Lotes visuais do histórico (uma pendência = um `batchId`, §5) a partir da
	// listagem do server load. O badge conta itens `responded` — respostas
	// aguardando revisão do analista.
	const pendencyBatches = $derived<PendingBatch[]>(toPendingBatches(pendencies));
	const respondedPendencyCount = $derived(
		pendencyBatches.reduce((count, batch) => count + batch.respondedCount, 0)
	);

	// Criação direta pela aba de histórico (§4): mesmo modal de lote único da
	// 123, com seleção de campos interna. Bloqueada com lote em aberto (D-P22).
	const openBatch = $derived(findOpenBatch(pendencyBatches));

	let showCreateModal = $state(false);
	let isCreateSaving = $state(false);
	let createError = $state<string | null>(null);

	function handleOpenCreate(): void {
		if (openBatch) return;
		createError = null;
		showCreateModal = true;
	}

	// Atalho do modal para o fluxo de alteração de campos do Quick Action
	// (marcação por campo): fecha o modal e reutiliza aquele fluxo — sem
	// duplicar a implementação. Repassa o rascunho (observação + anexo)
	// digitado no modal para que o fluxo de marcação o preserve.
	function handleRequestFieldChange(draft?: {
		observation: string;
		requestAttachment: boolean;
	}): void {
		showCreateModal = false;
		onRequestFieldChange?.(draft);
	}

	async function handleCreateConfirm(value: {
		observation: string;
		requestAttachment: boolean;
		items: { fieldKey: string; comment: string }[];
	}): Promise<void> {
		if (isCreateSaving || openBatch) return;
		const payload = buildCreatePendingItemsPayload({
			observation: value.observation,
			requestAttachment: value.requestAttachment,
			items: value.items
		});
		isCreateSaving = true;
		createError = null;
		const result = await requestFieldChange(solicitation.protocol, payload);
		isCreateSaving = false;
		if (result.ok) {
			showCreateModal = false;
			toastState.add('Pendência solicitada com sucesso.', 'success');
			await invalidateAll();
		} else {
			createError = result.error.message;
		}
	}

	let isHydrated = $state(false);
	onMount(() => {
		isHydrated = true;
	});

	// Badge da Conversa: não lidas do participante atual, atualizado pelo painel.
	let conversationUnread = $state(0);
	const conversationBadgeCount = $derived(
		Math.max(conversationUnread, notificationState.unreadConversationCount(solicitation.protocol))
	);

	// O badge de observações representa itens ainda não visualizados pelo usuário,
	// não notificações.
	let specTabs = $derived<readonly SpecTabDefinition[]>([
		{ id: 'informacoes', label: 'Informações', icon: 'description', enabled: true },
		{ id: 'triagem', label: 'Triagem', icon: 'filter', enabled: true },
		{
			id: 'mapeamento',
			label: 'Mapeamento',
			icon: 'calendarCheck',
			enabled: true
		},
		{
			id: 'tempo-status',
			label: 'Tempo por Status',
			icon: 'schedule',
			enabled: true
		},
		{
			id: 'historico',
			label: 'Histórico de Pendências',
			icon: 'history',
			enabled: true,
			badge: respondedPendencyCount > 0 ? respondedPendencyCount : undefined
		},
		{
			id: 'observacoes',
			label: 'Observações Internas',
			icon: 'info',
			enabled: true,
			badge: internalNotesUnseenCount > 0 ? internalNotesUnseenCount : undefined
		},
		{
			id: 'conversa',
			label: 'Conversa',
			icon: 'chat',
			enabled: true,
			badge: conversationBadgeCount > 0 ? conversationBadgeCount : undefined
		}
	]);

	const currentUser = $derived(page.data.user);
	// Exportação interna segue a mesma chave da fila e da home (`queue:export`).
	const canExportPdf = $derived(canExportInternalPdf(currentUser));
	// Responsável do mapeamento do primeiro GET da solicitação + `/auth/me`
	// (via `page.data.user`) — nunca do GET do mapeamento.
	const mappingAssigneeId = $derived(solicitation.mappingAssignee?.id ?? null);
	const assigneeId = $derived(solicitation.assignee?.id ?? null);

	// `request:write`/`triage:read`/`internal_note:read` somam os vínculos de
	// triagem e mapeamento, como no backend. A aba de Triagem fica visível ao
	// designado do mapeamento, porém somente leitura (`triage:write` continua
	// exclusivo da triagem).
	const canEdit = $derived(
		canAccessCurrentResponsible('request:write', currentUser, assigneeId, mappingAssigneeId)
	);
	const canViewTriageTab = $derived(
		canAccessCurrentResponsible('triage:read', currentUser, assigneeId, mappingAssigneeId)
	);
	// Pendências continuam exclusivas da triagem.
	const canViewPendenciesTab = $derived(
		canAccessResponsible('pending_item:read', currentUser, assigneeId)
	);
	const canViewInternalNotesTab = $derived(
		canAccessCurrentResponsible('internal_note:read', currentUser, assigneeId, mappingAssigneeId)
	);
	// A Conversa pertence ao Responsável da fase ativa. O histórico de
	// Mapeamentos revela se há uma linha aberta; sem ela, a triagem continua.
	const conversationResponsibleId = $derived(
		resolveConversationResponsibleId({
			triageAssigneeId: assigneeId,
			initialMappingAssigneeId: mappingAssigneeId,
			mappings,
			mappingsAvailable: internalNotes !== null,
			lastReopenedAt
		})
	);
	const canViewConversationTab = $derived(
		canAccessConversation(currentUser, conversationResponsibleId)
	);
	const canWriteConversationTab = $derived(
		canWriteConversation(currentUser, conversationResponsibleId)
	);
	const isCurrentConversationResponsible = $derived(
		Boolean(currentUser && currentUser.id === conversationResponsibleId)
	);

	// A edição do mapeamento é exclusiva do designado do mapeamento.
	const canEditMapping = $derived(
		can('mapping:write', 'all', currentUser) ||
			(can('mapping:write', 'assigned', currentUser) &&
				Boolean(currentUser && mappingAssigneeId === currentUser.id))
	);
	// "Tempo por Status" é informação da própria solicitação: segue a custódia
	// de `request:read` (qualquer ou responsável de triagem/mapeamento).
	const canViewStatusTimeTab = $derived(
		canAccessCurrentResponsible('request:read', currentUser, assigneeId, mappingAssigneeId)
	);

	const displayTabs = $derived(
		specTabs.filter(
			(tab) =>
				(tab.id !== 'triagem' || canViewTriageTab) &&
				(tab.id !== 'tempo-status' || canViewStatusTimeTab) &&
				(tab.id !== 'historico' || canViewPendenciesTab) &&
				(tab.id !== 'observacoes' || canViewInternalNotesTab) &&
				(tab.id !== 'conversa' || canViewConversationTab)
		)
	);

	function resolveActiveTab(param: string | null): SpecTabId {
		const tab = specTabs.find((item) => item.id === param);
		if (tab && tab.enabled) {
			if (tab.id === 'triagem' && !canViewTriageTab) return DEFAULT_TAB_ID;
			if (tab.id === 'tempo-status' && !canViewStatusTimeTab) return DEFAULT_TAB_ID;
			if (tab.id === 'historico' && !canViewPendenciesTab) return DEFAULT_TAB_ID;
			if (tab.id === 'observacoes' && !canViewInternalNotesTab) return DEFAULT_TAB_ID;
			if (tab.id === 'conversa' && !canViewConversationTab) return DEFAULT_TAB_ID;
			return tab.id;
		}
		return DEFAULT_TAB_ID;
	}

	// Durante a edição das informações a aba fica travada em `informacoes`
	// para não perder o rascunho (o mapeamento tem fluxo próprio de edição).
	const activeTab = $derived(
		isEditMode ? DEFAULT_TAB_ID : resolveActiveTab(page.url.searchParams.get('aba'))
	);

	const activeTabLabel = $derived(
		specTabs.find((tab) => tab.id === activeTab)?.label ??
			specTabs.find((tab) => tab.id === DEFAULT_TAB_ID)?.label ??
			DEFAULT_TAB_ID
	);

	function handleTabSelect(tab: SpecTabDefinition) {
		if (!tab.enabled || isEditMode) return;
		if (tab.id === 'triagem' && !canViewTriageTab) return;
		if (tab.id === 'tempo-status' && !canViewStatusTimeTab) return;
		if (tab.id === 'historico' && !canViewPendenciesTab) return;
		if (tab.id === 'observacoes' && !canViewInternalNotesTab) return;
		if (tab.id === 'conversa' && !canViewConversationTab) return;
		clearSaveSuccess();

		const url = new URL(page.url);
		url.searchParams.set('aba', tab.id);

		// Plugin não aceita query string após resolve() (eslint-plugin-svelte#1327);
		// o pathname atual já contém o protocolo da rota.
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		void goto(`${url.pathname}?${url.searchParams.toString()}`, {
			noScroll: true,
			keepFocus: true
		});
	}

	async function handleConversationReference(reference: ConversationReference): Promise<void> {
		if (reference.type === 'pendency') {
			const tab = specTabs.find((item) => item.id === 'historico');
			if (tab) handleTabSelect(tab);
			await tick();
			await focusPendencyItem(reference.targetId);
			return;
		}

		const sectionId = adminConversationSectionForReference(reference);

		if (!sectionId) return;

		const targetTabId = sectionId.startsWith('mapping-') ? 'mapeamento' : 'informacoes';

		if (activeTab !== targetTabId) {
			const tab = specTabs.find((item) => item.id === targetTabId);
			if (tab) handleTabSelect(tab);
		}

		await tick();
		await focusConversationSection(sectionId);
	}

	function handleTabKeydown(event: KeyboardEvent, tab: SpecTabDefinition): void {
		const tabs = displayTabs.filter(
			(item) => item.enabled && (!isEditMode || item.id === DEFAULT_TAB_ID)
		);
		const currentIndex = tabs.findIndex((item) => item.id === tab.id);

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

		handleTabSelect(nextTab);
		void tick().then(() => {
			document.getElementById(`spec-tab-${nextTab.id}`)?.focus();
		});
	}

	function ensureInfoTab(): void {
		if (activeTab !== DEFAULT_TAB_ID) {
			const tab = specTabs.find((item) => item.id === DEFAULT_TAB_ID);
			if (tab) handleTabSelect(tab);
		}
	}

	// Ao entrar no modo de marcação, a aba de Informações é obrigatória (é onde
	// os campos editáveis ficam visíveis). Rascunho é mantido entre abas.
	$effect(() => {
		if (isPendencyMode && !wasPendencyMode) {
			ensureInfoTab();
		}
		wasPendencyMode = isPendencyMode;
	});

	// ---- Modo de edição (issue #121) ----

	let draft = $state<EditableDraft | null>(null);
	let errors = $state<Record<string, string>>({});
	let isSaving = $state(false);
	let saveError = $state<string | null>(null);
	let saveSuccess = $state<string | null>(null);
	let showDiscardModal = $state(false);
	let editButton = $state<HTMLButtonElement | null>(null);
	let detailsCard = $state<HTMLElement | null>(null);
	let wasPendencyMode = false;

	const SAVE_SUCCESS_TIMEOUT_MS = 4000;
	let saveSuccessTimer: ReturnType<typeof setTimeout> | undefined;

	function clearSaveSuccess(): void {
		if (saveSuccessTimer !== undefined) {
			clearTimeout(saveSuccessTimer);
			saveSuccessTimer = undefined;
		}
		saveSuccess = null;
	}

	onDestroy(clearSaveSuccess);

	const successMessage = $derived(saveSuccess);

	const prefersReducedMotion =
		typeof window !== 'undefined' &&
		typeof window.matchMedia === 'function' &&
		window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	// Transição única suave: mesma distância/duração para entrada/saída evita "pulo"
	// quando os dois ramos ({#if}/{:else}) trocam simultaneamente.
	const editButtonFlight = {
		in: { x: 100, duration: prefersReducedMotion ? 0 : 160, delay: prefersReducedMotion ? 0 : 80 },
		out: { x: 100, duration: prefersReducedMotion ? 0 : 140 }
	};
	const editActionsFlight = {
		in: { x: 100, duration: prefersReducedMotion ? 0 : 160, delay: prefersReducedMotion ? 0 : 80 },
		out: { x: 100, duration: prefersReducedMotion ? 0 : 140 }
	};
	const tabFlyIn = prefersReducedMotion ? { duration: 0 } : { y: 8, duration: 220, delay: 40 };
	const tabFadeOut = prefersReducedMotion ? { duration: 0 } : { duration: 120 };

	function focusFirstEditable(selectorScope: string | null): void {
		const root = detailsCard;
		if (!root) return;
		const selector = selectorScope
			? `${selectorScope} input:not(:disabled), ${selectorScope} select:not(:disabled), ${selectorScope} textarea:not(:disabled)`
			: '.field-editor input:not(:disabled), .field-editor select:not(:disabled), .field-editor textarea:not(:disabled)';
		const target = root.querySelector<HTMLElement>(selector);
		target?.focus();
	}

	function handleEdit(): void {
		draft = toEditableDraft(solicitation);
		errors = {};
		saveError = null;
		clearSaveSuccess();
		isEditMode = true;
		ensureInfoTab();
		tick().then(() => focusFirstEditable(null));
	}

	function exitEditMode(): void {
		isEditMode = false;
		draft = null;
		errors = {};
		saveError = null;
		showDiscardModal = false;
		ensureInfoTab();
		tick().then(() => editButton?.focus());
	}

	function handleCancel(): void {
		if (!draft) {
			exitEditMode();
			return;
		}
		if (checkDraftDirty(draft, solicitation)) {
			showDiscardModal = true;
			return;
		}
		exitEditMode();
	}

	function handleFieldChange(path: string, value: string): void {
		if (!draft) return;
		applyFieldChange(draft, path, value);
		// Padrão clearError do formulário: limpa o erro do campo (e do par
		// escolha/detalhe) sem validar o restante.
		if (path.endsWith('Detail')) {
			delete errors[path];
			delete errors[path.slice(0, -'Detail'.length)];
		} else {
			delete errors[path];
			delete errors[`${path}Detail`];
		}
	}

	function handleFieldBlur(path: string): void {
		if (!draft) return;
		const next = validateEditField(draft, path);
		const related = path.endsWith('Detail')
			? [path, path.slice(0, -'Detail'.length)]
			: [path, `${path}Detail`];
		for (const key of related) delete errors[key];
		Object.assign(errors, next);
	}

	async function handleExportPdf(): Promise<void> {
		if (!canExportPdf || isExportingPdf) return;

		isExportingPdf = true;

		try {
			const result = await exportInternalRequestPdf(solicitation.protocol);

			if (!result.ok) {
				notifyError(result.error.message);
				return;
			}

			startDownload(result.data.blob, result.data.filename);
		} finally {
			isExportingPdf = false;
		}
	}

	async function handleSave(): Promise<void> {
		if (!draft || isSaving) return;
		const validation = validateEditDraft(draft);
		errors = validation;
		if (Object.keys(validation).length > 0) {
			saveError = 'Revise os campos destacados antes de salvar.';
			toastState.add('Revise os campos destacados antes de salvar.', 'error');
			tick().then(() => focusFirstEditable('.field-editor.is-invalid'));
			return;
		}
		isSaving = true;
		saveError = null;
		clearSaveSuccess();
		const result = await updateInternalRequest(
			solicitation.protocol,
			toUpdatePayload(draft, solicitation)
		);
		isSaving = false;
		if (result.ok) {
			isEditMode = false;
			draft = null;
			errors = {};
			clearSaveSuccess();
			saveSuccess = 'Alterações salvas com sucesso.';
			saveSuccessTimer = setTimeout(() => {
				saveSuccess = null;
				saveSuccessTimer = undefined;
			}, SAVE_SUCCESS_TIMEOUT_MS);
			toastState.add('Alterações salvas com sucesso.', 'success');
			onSaveSuccess?.(result.data);
			await invalidateAll();
			tick().then(() => editButton?.focus());
		} else {
			saveError = result.error.message;
			toastState.add(result.error.message, 'error');
			onSaveError?.(result.error.message);
		}
	}

	function handleInternalNotesLoaded(): void {
		// A página inicial passa a vir do server load (fonte autoritativa);
		// páginas antigas já paginadas continuam no delta para preservar o scroll.
		olderItems = [];
		olderNextCursor = null;
		deltaAnchorCursor = null;
		optimisticNotes = [];
		internalNotesUnseenCountOverride = null;
		internalNotesLoadError = null;
		// `triages`/`mappings` derivam do server load; revalida o load para
		// manter os históricos em sincronia após um reload manual.
		void invalidateAll();
	}

	// Página mais antiga (já em ordem canônica) entra acima da janela atual;
	// unseenCount e históricos são idênticos em toda página (D-N9/D-N14) —
	// este handler não toca neles.
	function handleInternalNotesOlderLoaded(
		olderPageItems: TimelineItem[],
		nextCursor: string | null
	): void {
		// A primeira página antiga ancora o delta no cursor vigente da página
		// inicial do servidor: é esse cursor que garante a continuidade keyset.
		if (olderItems.length === 0) {
			deltaAnchorCursor = internalNotes?.nextCursor ?? null;
		}
		olderItems = [...olderPageItems, ...olderItems];
		olderNextCursor = nextCursor;
	}

	function handleInternalNotesLoadError(message: string, retryable: boolean): void {
		internalNotesLoadError = message;
		internalNotesRetryableState = retryable;
	}

	function handleInternalNoteCreated(note: TimelineNote): void {
		// POST devolve a nota mais nova → delta otimista até o load confirmá-la.
		optimisticNotes = [...optimisticNotes, note];
	}

	function handleInternalNotesMarkedRead(): void {
		internalNotesUnseenCountOverride = 0;
	}

	// Reancoragem do delta após `invalidateAll`: quando um item novo entra na
	// página inicial, o item de borda desliza para a página seguinte e o delta
	// (paginado a partir do cursor antigo) perde a continuidade — some 1 item.
	// Aqui rebuscamos as páginas antigas a partir do cursor atual do servidor,
	// até reencontrar o item mais antigo já carregado (ou esgotar as páginas),
	// preservando o scroll.
	$effect(() => {
		const currentAnchor = internalNotes?.nextCursor ?? null;
		const needsReanchor =
			olderItems.length > 0 && !isReanchoring && currentAnchor !== deltaAnchorCursor;
		if (!needsReanchor) return;

		// Item mais antigo já carregado: ponto de parada da reancoragem.
		const oldestLoadedId = olderItems[0]?.id ?? null;
		const serverCursor = currentAnchor;
		void reanchorOlderPages(serverCursor, oldestLoadedId);
	});

	async function reanchorOlderPages(
		serverCursor: string | null,
		oldestLoadedId: string | null
	): Promise<void> {
		if (isReanchoring) return;
		isReanchoring = true;
		const collected: TimelineItem[] = [];
		let cursor = serverCursor;
		let reachedOldest = oldestLoadedId === null;
		// Percorre páginas a partir do cursor atual até reencontrar o item mais
		// antigo antes carregado; cobre a lacuna de borda sem perder o extremo.
		while (cursor !== null && !reachedOldest) {
			const result = await getInternalNotes(solicitation.protocol, { cursor });
			if (!result.ok) break;
			// Página chega mais-recente-primeiro → inverte para ordem canônica.
			const page = [...result.data.items].reverse();
			collected.unshift(...page);
			if (page.some((item) => item.id === oldestLoadedId)) reachedOldest = true;
			cursor = result.data.nextCursor;
		}
		olderItems = collected;
		olderNextCursor = cursor;
		deltaAnchorCursor = serverCursor;
		isReanchoring = false;
	}

	// ---- Histórico de pendências (contrato v0.4, visão do analista) ----

	async function handleRetryPendencies(): Promise<Result<ListPendenciesResponse>> {
		return listPendencies(solicitation.protocol);
	}

	// A revisão (individual por item ou parcial do lote, §7–§8) vive no
	// PendingItemsModal — o histórico só delega, sem duplicar a regra.
	// `reviewFocusBatchId` abre o modal com a aba de respondidas e rola até o lote.
	let showReviewModal = $state(false);
	let reviewFocusBatchId = $state<string | null>(null);

	function handleReviewBatch(batch: PendingBatch): void {
		reviewFocusBatchId = batch.batchId;
		showReviewModal = true;
	}

	function handleReviewModalClose(): void {
		showReviewModal = false;
		reviewFocusBatchId = null;
	}

	async function handleReviewSaved(): Promise<void> {
		handleReviewModalClose();
		await invalidateAll();
	}
</script>

<section
	class="details-card"
	aria-label="Detalhes da solicitação"
	bind:this={detailsCard}
	data-testid="spec-tabs"
	data-hydrated={isHydrated}
>
	<div class="tabs-bar" role="tablist" aria-label="Abas da solicitação">
		<div class="tabs-left">
			{#each displayTabs as tab (tab.id)}
				<button
					type="button"
					role="tab"
					id={`spec-tab-${tab.id}`}
					aria-selected={activeTab === tab.id}
					aria-disabled={!tab.enabled || (isEditMode && tab.id !== 'informacoes')
						? 'true'
						: undefined}
					aria-controls="spec-panel"
					disabled={!tab.enabled || (isEditMode && tab.id !== 'informacoes')}
					class="tab-item"
					class:active={activeTab === tab.id}
					class:disabled={!tab.enabled || (isEditMode && tab.id !== 'informacoes')}
					tabindex={activeTab === tab.id ? 0 : -1}
					onclick={() => handleTabSelect(tab)}
					onkeydown={(event) => handleTabKeydown(event, tab)}
				>
					<Icon iconName={tab.icon} iconSize="sm" />
					<span>{tab.label}</span>
					{#if tab.badge}
						<span
							class="tab-badge"
							aria-label={tab.id === 'historico'
								? `${tab.badge} respostas de pendência aguardando revisão`
								: tab.id === 'conversa'
									? `${tab.badge} mensagens não lidas na Conversa`
									: `${tab.badge} observações ainda não visualizadas`}
						>
							{tab.badge}
						</span>
					{/if}
				</button>
			{/each}
		</div>
		<div class="tabs-right">
			{#if isEditMode}
				<div
					class="edit-actions"
					role="group"
					aria-label="Ações de edição"
					in:fly={editActionsFlight.in}
					out:fly={editActionsFlight.out}
				>
					<Button
						variant="primary"
						disabled={isSaving}
						loading={isSaving}
						title={isSaving ? 'Salvando alterações…' : 'Salvar alterações'}
						onclick={handleSave}
					>
						<Icon iconName="check" iconSize="sm" />
						<span>{isSaving ? 'Salvando…' : 'Salvar'}</span>
					</Button>
					<Button
						variant="outline-neutral"
						disabled={isSaving}
						title="Descartar alterações e voltar"
						onclick={handleCancel}
					>
						<Icon iconName="close" iconSize="sm" />
						<span>Cancelar</span>
					</Button>
				</div>
			{:else if isPendencyMode}
				<div
					class="edit-actions"
					role="group"
					aria-label="Ações de solicitação de alteração"
					in:fly={editActionsFlight.in}
					out:fly={editActionsFlight.out}
				>
					<Button
						variant="primary"
						disabled={isPendencySaving}
						loading={isPendencySaving}
						title={isPendencySaving
							? 'Enviando solicitação…'
							: pendencyCount === 0
								? 'Solicitar pendência (observação e/ou campos)'
								: 'Revisar e solicitar pendência'}
						onclick={onPendencySave}
					>
						<Icon iconName="flag" iconSize="sm" />
						<span>
							{isPendencySaving
								? 'Enviando…'
								: pendencyCount === 0
									? 'Solicitar pendência'
									: `Solicitar pendência (${pendencyCount})`}
						</span>
					</Button>
					<Button
						variant="outline-neutral"
						disabled={isPendencySaving}
						title="Cancelar solicitação de alteração"
						onclick={onPendencyCancel}
					>
						<Icon iconName="close" iconSize="sm" />
						<span>Cancelar</span>
					</Button>
				</div>
			{:else if canEdit && activeTab === 'informacoes'}
				<button
					type="button"
					bind:this={editButton}
					class="tab-item"
					in:fly={editButtonFlight.in}
					out:fly={editButtonFlight.out}
					title="Editar informações da solicitação"
					onclick={handleEdit}
				>
					<Icon iconName="edit" iconSize="sm" />
					<span>Editar</span>
				</button>
			{/if}

			{#if canExportPdf && !isEditMode && !isPendencyMode}
				<ExportPdfButton loading={isExportingPdf} onExport={() => void handleExportPdf()} />
			{/if}
		</div>
	</div>

	{#if saveError}
		<p class="save-feedback save-error" role="alert">{saveError}</p>
	{/if}
	{#if successMessage && !isEditMode}
		<p class="save-feedback save-success" role="status">{successMessage}</p>
	{/if}

	<div
		id="spec-panel"
		class="tab-content"
		role="tabpanel"
		aria-labelledby={`spec-tab-${activeTab}`}
	>
		{#key activeTab}
			<div class="tab-panel-inner" in:fly={tabFlyIn} out:fade={tabFadeOut}>
				{#if activeTab === 'informacoes'}
					<InfoSection
						{solicitation}
						{isEditMode}
						{draft}
						{errors}
						onFieldChange={handleFieldChange}
						onFieldBlur={handleFieldBlur}
						{isPendencyMode}
						{markedFieldKeys}
						{onFieldPendencyClick}
						{onFieldPendencyRemove}
					/>
				{:else if activeTab === 'triagem'}
					<TriageSection
						{solicitation}
						onTriageSuccess={(updated) => {
							onTriageSuccess?.(updated);
							onSaveSuccess?.(updated);
						}}
						{onOpenCalculator}
					/>
				{:else if activeTab === 'mapeamento'}
					<MappingSection
						{solicitation}
						canEdit={canEditMapping}
						statuses={page.data.portalConfig.statuses ?? []}
						onSaved={onMappingSuccess}
					/>
				{:else if activeTab === 'tempo-status'}
					{#key statusTimeRefreshKey}
						<StatusTimeSection protocol={solicitation.protocol} />
					{/key}
				{:else if activeTab === 'historico'}
					<ConversationHistory
						initialBatches={pendencyBatches}
						initialLoading={false}
						initialError={pendenciesError}
						correctionAlertBatchId={solicitation.correctionAlert?.batchId ?? null}
						canRequestCreate={!openBatch}
						onRetry={handleRetryPendencies}
						onReviewBatch={handleReviewBatch}
						onRequestCreate={handleOpenCreate}
					/>
				{:else if activeTab === 'conversa'}
					<ConversationPanel
						protocol={solicitation.protocol}
						mode="internal"
						viewerId={currentUser?.id ?? ''}
						isRequester={false}
						canWrite={canWriteConversationTab}
						canModerate={canWriteConversationTab}
						canMarkRead={isCurrentConversationResponsible}
						canManageMessages={canWriteConversationTab}
						enableRealtime={canViewConversationTab}
						onReferenceClick={(reference) => void handleConversationReference(reference)}
						onUnreadChange={(count) => (conversationUnread = count)}
					/>
				{:else if activeTab === 'observacoes'}
					<InternalNotesSection
						protocol={solicitation.protocol}
						{assigneeId}
						{mappingAssigneeId}
						items={timelineItems}
						nextCursor={timelineNextCursor}
						{triages}
						{mappings}
						loadError={internalNotesLoadError}
						loadRetryable={internalNotesRetryableState}
						currentUserId={currentUser?.id ?? ''}
						onNotesLoaded={handleInternalNotesLoaded}
						onOlderLoaded={handleInternalNotesOlderLoaded}
						onLoadError={handleInternalNotesLoadError}
						onNoteCreated={handleInternalNoteCreated}
						onMarkedRead={handleInternalNotesMarkedRead}
					/>
				{:else}
					<p class="placeholder">Conteúdo de {activeTabLabel} — implementação futura</p>
				{/if}
			</div>
		{/key}
	</div>
</section>

{#if showCreateModal}
	<PendencyRequestModal
		entries={[]}
		isSaving={isCreateSaving}
		serverError={createError}
		onConfirm={(value) => void handleCreateConfirm(value)}
		onRequestFieldChange={handleRequestFieldChange}
		onclose={() => (showCreateModal = false)}
	/>
{/if}

{#if showReviewModal}
	<PendingItemsModal
		protocol={solicitation.protocol}
		{currentUser}
		assigneeId={solicitation.assignee?.id ?? null}
		initialTab="responded"
		focusBatchId={reviewFocusBatchId}
		onclose={handleReviewModalClose}
		onSaved={() => void handleReviewSaved()}
	/>
{/if}

{#if showDiscardModal}
	<Modal title="Descartar alterações?" onclose={() => (showDiscardModal = false)}>
		<div class="discard-body">
			<p>Há alterações não salvas. Deseja descartá-las e sair do modo de edição?</p>
			<div class="discard-actions">
				<Button variant="outline-neutral" onclick={() => (showDiscardModal = false)}>
					Continuar editando
				</Button>
				<Button variant="primary" onclick={exitEditMode}>Descartar alterações</Button>
			</div>
		</div>
	</Modal>
{/if}

<style>
	.details-card {
		background: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-sm);
		box-shadow: var(--regular-shadow);
		padding: var(--spacing-lg);
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
		word-break: break-word;
		min-width: 0;
		overflow: hidden;
	}

	.tabs-bar {
		display: flex;
		align-items: center;
		gap: 4px;
		flex-wrap: wrap;
		border-bottom: 1px solid var(--white-gray);
		padding-bottom: 12px;
		margin-bottom: 4px;
	}

	.tabs-left {
		display: flex;
		align-items: center;
		gap: 4px;
		flex-wrap: wrap;
	}

	.tabs-right {
		display: flex;
		align-items: center;
		gap: 4px;
		margin-left: auto;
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
		position: relative;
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

	.tab-item.disabled {
		opacity: 0.7;
		cursor: not-allowed;
	}

	.tab-item.disabled:hover {
		background: transparent;
	}

	.tab-item.active.disabled {
		opacity: 1;
	}

	.tab-badge {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 18px;
		height: 18px;
		padding: 0 5px;
		border-radius: 999px;
		background: var(--secondary-color);
		color: var(--on-primary);
		font-size: 11px;
		font-weight: 700;
		line-height: 1;
	}

	.tab-item.active .tab-badge {
		background: var(--white);
		color: var(--primary-color);
	}

	.edit-actions {
		display: inline-flex;
		align-items: center;
		gap: 8px;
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
		border: 1px solid var(--status-red);
	}

	.save-success {
		background-color: var(--status-green-bg);
		color: var(--status-green);
		border: 1px solid var(--status-green);
	}

	.discard-body {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
	}

	.discard-body p {
		margin: 0;
		font-family: var(--font-inter);
		font-size: 14px;
		color: var(--black);
		line-height: 1.5;
	}

	.discard-actions {
		display: flex;
		justify-content: flex-end;
		gap: var(--spacing-sm);
		flex-wrap: wrap;
	}

	.tab-content {
		display: flex;
		flex-direction: column;
		min-height: 200px;
	}

	.placeholder {
		font-family: var(--font-inter);
		font-size: 14px;
		color: var(--gray);
		padding: var(--spacing-md) 0;
		margin: 0;
	}

	@media (max-width: 768px) {
		.tabs-right {
			margin-left: 0;
			margin-top: 4px;
		}

		.details-card {
			padding: var(--spacing-md);
		}
	}

	@media (max-width: 640px) {
		.tabs-bar {
			gap: 6px;
		}

		.tab-item {
			padding: 6px 10px;
			font-size: 12px;
		}
	}
</style>
