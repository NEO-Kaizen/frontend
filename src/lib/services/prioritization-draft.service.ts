import { browser } from '$app/environment';
import {
	isPrioritizationLevel,
	type CriterionNotes,
	type PrioritizationResult
} from '$lib/types/prioritization';

const STORAGE_PREFIX = 'maat:prioritization:';

function prioritizationKey(protocol: string): string {
	return `${STORAGE_PREFIX}${protocol.trim().toLowerCase()}`;
}

function draftKey(protocol: string): string {
	return `${prioritizationKey(protocol)}:draft`;
}

function mockSavedKey(protocol: string): string {
	return `${prioritizationKey(protocol)}:mock-saved`;
}

function isMockPrioritizationEnabled(): boolean {
	// Compilado para `false` no build de produção; o snapshot só é escrito
	// pelo módulo de mock, nunca pelo fluxo real.
	return import.meta.env.DEV;
}

export interface PrioritizationDraft {
	notes: CriterionNotes;
	justification: string;
	// Result persistido após cálculo — permite reabrir calculadora com score visível sem recalcular (R5)
	result?: PrioritizationResult | null;
	// Justificativa aceita da Sugestão de prioridade — permanece somente leitura
	// ao reabrir o rascunho.
	isJustificationFromSuggestion?: boolean;
}

function isValidResult(value: unknown): boolean {
	if (value === null || value === undefined) return true;
	if (typeof value !== 'object' || value === null) return false;
	const r = value as Record<string, unknown>;
	return (
		typeof r.score === 'number' && typeof r.maxScore === 'number' && isPrioritizationLevel(r.level)
	);
}

function isValidDraft(value: unknown): value is PrioritizationDraft {
	if (typeof value !== 'object' || value === null) return false;
	const v = value as Record<string, unknown>;
	if (typeof v.justification !== 'string') return false;
	if (typeof v.notes !== 'object' || v.notes === null || Array.isArray(v.notes)) return false;
	// Valida notas: chaves string com valores 1..5 ou ausência
	for (const [k, note] of Object.entries(v.notes as Record<string, unknown>)) {
		if (typeof k !== 'string') return false;
		if (note !== undefined && note !== null) {
			if (typeof note !== 'number' || note < 1 || note > 5) return false;
		}
	}
	if ('result' in v && !isValidResult(v.result)) return false;
	if (
		'isJustificationFromSuggestion' in v &&
		typeof v.isJustificationFromSuggestion !== 'boolean'
	) {
		return false;
	}
	return true;
}

// ---- Draft não-finalizado (antes de salvar) ----
// Mantém digitação mesmo antes de salvar, sobrevive a reload/minimizar/fechar via sessionStorage
export function savePrioritizationDraft(protocol: string, draft: PrioritizationDraft | null): void {
	if (!browser) return;
	try {
		const key = draftKey(protocol);
		if (draft === null) {
			sessionStorage.removeItem(key);
			return;
		}
		sessionStorage.setItem(key, JSON.stringify(draft));
	} catch {
		// storage pode estar cheio/bloqueado — falha silenciosa
	}
}

export function loadPrioritizationDraft(protocol: string): PrioritizationDraft | null {
	if (!browser) return null;
	try {
		const raw = sessionStorage.getItem(draftKey(protocol));
		if (!raw) return null;
		const parsed: unknown = JSON.parse(raw);
		return isValidDraft(parsed) ? parsed : null;
	} catch {
		return null;
	}
}

export function clearPrioritizationDraft(protocol: string): void {
	if (!browser) return;
	try {
		sessionStorage.removeItem(draftKey(protocol));
	} catch {
		// ignore
	}
}

// ---- Estado salvo simulado pelo backend mock (somente DEV) ----
// O backend real devolve o estado salvo pelo detalhe interno. No modo mock o
// PUT roda no browser, enquanto o reload executa o load no servidor; este
// snapshot local evita que a simulação perca notas/justificativa no reload.
// Nunca é usado quando os mocks estão desligados.
export function savePrioritizationMockSaved(protocol: string, draft: PrioritizationDraft): void {
	if (!browser || !isMockPrioritizationEnabled()) return;
	try {
		sessionStorage.setItem(mockSavedKey(protocol), JSON.stringify(draft));
	} catch {
		// storage indisponível — o mock mantém apenas o estado em memória
	}
}

export function loadPrioritizationMockSaved(protocol: string): PrioritizationDraft | null {
	if (!browser || !isMockPrioritizationEnabled()) return null;
	try {
		const raw = sessionStorage.getItem(mockSavedKey(protocol));
		if (!raw) return null;
		const parsed: unknown = JSON.parse(raw);
		return isValidDraft(parsed) ? parsed : null;
	} catch {
		return null;
	}
}

// O estado salvo vem do detalhe interno do servidor (`notes`, `justification`
// e `prioritization`), não de um snapshot local: assim a reabertura e o reload
// refletem a última avaliação persistida. O snapshot acima cobre apenas o mock.
