/** Motivo de pausa aceito pela política oficial de SLA. */
export type SlaPauseReason = 'requester' | 'third_party';

/** Snapshot do Status vigente quando a pausa foi aberta. */
export interface SlaPauseStatusSnapshot {
	statusId: number | null;
	name: string;
}

/** Ator que abriu ou encerrou a pausa. */
export interface SlaPauseActor {
	userId: number;
	displayName: string;
}

/** Pausa em andamento. */
export interface SlaCurrentPause {
	pauseId: string;
	reason: SlaPauseReason;
	justification: string;
	dependencyDescription: string;
	supplierName: string | null;
	externalProtocol: string | null;
	statusAtPause: SlaPauseStatusSnapshot | null;
	startedAt: string;
	createdBy: SlaPauseActor | null;
}

/** Pausa já encerrada, preservada no histórico. */
export interface SlaPauseHistoryEntry extends SlaCurrentPause {
	endedAt: string;
	durationMinutes: number;
	endedBy: SlaPauseActor | null;
	resumeNote: string | null;
}

/** Estado do SLA de uma solicitação. */
export interface SlaPauseStateResponse {
	protocol: string;
	isPaused: boolean;
	currentPause: SlaCurrentPause | null;
	history: SlaPauseHistoryEntry[];
	totalPausedMinutes: number;
	calculatedAt: string;
}

export interface PauseSlaPayload {
	reason: SlaPauseReason;
	justification: string;
	dependencyDescription: string;
	supplierName?: string;
	externalProtocol?: string;
}

export interface ResumeSlaPayload {
	resumeNote?: string;
}

export interface SlaPauseDraft {
	reason: SlaPauseReason | '';
	justification: string;
	dependencyDescription: string;
	supplierName: string;
	externalProtocol: string;
}

export const SLA_PAUSE_REASON_LABELS: Record<SlaPauseReason, string> = {
	requester: 'Solicitante',
	third_party: 'Terceiro ou fornecedor'
};

export const SLA_PAUSE_REASON_OPTIONS = (
	Object.entries(SLA_PAUSE_REASON_LABELS) as [SlaPauseReason, string][]
).map(([value, label]) => ({ value, label }));

export const SLA_JUSTIFICATION_MIN_LENGTH = 3;
export const SLA_JUSTIFICATION_MAX_LENGTH = 1000;
export const SLA_DEPENDENCY_MIN_LENGTH = 3;
export const SLA_DEPENDENCY_MAX_LENGTH = 1000;
export const SLA_SUPPLIER_MAX_LENGTH = 150;
export const SLA_EXTERNAL_PROTOCOL_MAX_LENGTH = 100;
export const SLA_RESUME_NOTE_MAX_LENGTH = 1000;

export function emptySlaPauseDraft(): SlaPauseDraft {
	return {
		reason: '',
		justification: '',
		dependencyDescription: '',
		supplierName: '',
		externalProtocol: ''
	};
}
