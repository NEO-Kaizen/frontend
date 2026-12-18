import type { AssetKey, PortalCategory, PortalStatus } from '$lib/types/portal-config';
import {
	SLA_FEDERATION_UNITS,
	SLA_HOLIDAY_SCOPES,
	SLA_IBGE_UF_PREFIXES,
	SLA_PRIORITIES,
	SLA_STAGES,
	type SlaFederationUnit,
	type SlaHolidayScope,
	type SlaStageKey
} from '$lib/types/sla-policy';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const TEXT_PATTERN = /^[A-Za-zÀ-ÖØ-öø-ÿ\s]+$/;

// Cor hexadecimal no formato #RRGGBB ou #RRGGBBAA — allowlist usada pelo
// service (sanitize do tema) e pelo mock (validação do PATCH). O alpha opcional
// cobre os fundos translúcidos dos status (ex.: `#ef444410`, ~10% do acento).
// Não aceita nome ou função.
const HEX_COLOR_PATTERN = /^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

export function isValidHexColor(value: unknown): value is string {
	return typeof value === 'string' && HEX_COLOR_PATTERN.test(value);
}

// Objeto simples (não nulo, não array) — guarda compartilhada para validar
// respostas externas antes de acessar campos.
export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Regras da identidade da plataforma (Card 2 / CONTRATO-BACKEND.md) — fonte
// única usada pelo service (sanitize), pelo mock e pela store (anti-salvar).
export const MAX_PLATFORM_NAME_LENGTH = 80;

export const MAX_PROTOCOL_MASK_LENGTH = 10;

export const PROTOCOL_MASK_PATTERN = /^[A-Za-z0-9]+$/;

// Regras de upload de assets (Card 4 / CONTRATO-BACKEND.md) — espelho das
// regras propostas para o endpoint POST /assets. Fonte única compartilhada
// pelo service (validação local antes do upload) e pelo mock.
export interface AssetFileRule {
	kinds: readonly string[];
	extensions: readonly string[];
	maxBytes: number;
}

const LOGO_FILE_RULE: AssetFileRule = {
	kinds: ['image/png', 'image/svg+xml'],
	extensions: ['.png', '.svg'],
	maxBytes: 2 * 1024 * 1024
};

const AVATAR_FILE_RULE: AssetFileRule = {
	kinds: ['image/jpeg', 'image/png'],
	extensions: ['.jpg', '.jpeg', '.png'],
	maxBytes: 2 * 1024 * 1024
};

const FAVICON_FILE_RULE: AssetFileRule = {
	kinds: ['image/x-icon', 'image/svg+xml', 'image/png'],
	extensions: ['.ico', '.svg', '.png'],
	maxBytes: 1 * 1024 * 1024
};

const LOGIN_IMAGE_FILE_RULE: AssetFileRule = {
	kinds: ['image/jpeg', 'image/png', 'image/webp'],
	extensions: ['.jpg', '.jpeg', '.png', '.webp'],
	maxBytes: 5 * 1024 * 1024
};

// A variante claro/escuro de cada imagem usa a mesma regra do asset base.
export const ASSET_FILE_RULES = {
	logoLightUrl: LOGO_FILE_RULE,
	logoDarkUrl: LOGO_FILE_RULE,
	avatarLightUrl: AVATAR_FILE_RULE,
	avatarDarkUrl: AVATAR_FILE_RULE,
	loginImageLightUrl: LOGIN_IMAGE_FILE_RULE,
	loginImageDarkUrl: LOGIN_IMAGE_FILE_RULE,
	faviconLightUrl: FAVICON_FILE_RULE,
	faviconDarkUrl: FAVICON_FILE_RULE
} satisfies Record<AssetKey, AssetFileRule>;

export function isValidAssetFile(asset: AssetKey, file: File): boolean {
	const rule = ASSET_FILE_RULES[asset];
	const extension = '.' + (file.name.split('.').pop() ?? '').toLowerCase();
	return rule.extensions.includes(extension) && rule.kinds.includes(file.type);
}

// URL de asset aceita no contrato: caminho relativo do próprio app ou http(s).
// Mesma regra usada pelo service (sanitize da resposta) e pelo mock (validação
// do PATCH de `assets`).
export function isValidAssetUrl(value: string): boolean {
	const url = value.trim();
	if (!url) return false;

	if (url.startsWith('/')) return true;

	try {
		const parsed = new URL(url);
		return parsed.protocol === 'http:' || parsed.protocol === 'https:';
	} catch {
		return false;
	}
}

// ---- Categorias da demanda (Card 5 / CONTRATO-BACKEND.md) ----

export const MAX_CATEGORIES = 50;

export const MAX_CATEGORY_NAME_LENGTH = 40;

export const MAX_CATEGORY_DESCRIPTION_LENGTH = 200;

export function isValidCategoryName(value: string): boolean {
	const trimmed = value.trim();
	return trimmed.length > 0 && trimmed.length <= MAX_CATEGORY_NAME_LENGTH;
}

export function isValidCategoryDescription(value: string): boolean {
	return value.length <= MAX_CATEGORY_DESCRIPTION_LENGTH;
}

// Nomes únicos comparando depois do trim, sem diferenciar maiúsculas.
export function areCategoryNamesUnique(categories: readonly PortalCategory[]): boolean {
	const seen = new Set<string>();
	for (const category of categories) {
		const normalized = category.name.trim().toLowerCase();
		if (seen.has(normalized)) return false;
		seen.add(normalized);
	}
	return true;
}

export function hasActiveCategory(categories: readonly PortalCategory[]): boolean {
	return categories.some((category) => category.isActive);
}

// ---- Detecção de duplicidade (RF16) ----

export const MIN_DUPLICATE_WINDOW_MONTHS = 1;

export const MAX_DUPLICATE_WINDOW_MONTHS = 36;

export function isValidDuplicateWindowMonths(value: unknown): value is number {
	return (
		typeof value === 'number' &&
		Number.isInteger(value) &&
		value >= MIN_DUPLICATE_WINDOW_MONTHS &&
		value <= MAX_DUPLICATE_WINDOW_MONTHS
	);
}

// ---- Status do ciclo de vida (Card 6 / amend v4) ----

export const MAX_STATUSES = 50;

export const MAX_STATUS_NAME_LENGTH = 40;

export const MIN_JUSTIFICATION_LENGTH = 1;

export const MAX_JUSTIFICATION_LENGTH = 4000;

export function isValidStatusName(value: string): boolean {
	const trimmed = value.trim();
	return trimmed.length > 0 && trimmed.length <= MAX_STATUS_NAME_LENGTH;
}

export function isValidStatusMode(value: unknown): boolean {
	return value === 'none' || value === 'free' || value === 'conclusion_only';
}

export function isValidJustification(value: string): boolean {
	const trimmed = value.trim();
	return trimmed.length >= MIN_JUSTIFICATION_LENGTH && trimmed.length <= MAX_JUSTIFICATION_LENGTH;
}

// Nomes únicos comparando depois do trim, sem diferenciar maiúsculas.
export function areStatusNamesUnique(statuses: readonly Pick<PortalStatus, 'name'>[]): boolean {
	const seen = new Set<string>();
	for (const status of statuses) {
		const normalized = status.name.trim().toLowerCase();
		if (seen.has(normalized)) return false;
		seen.add(normalized);
	}
	return true;
}

export function hasActiveStatus(statuses: readonly Pick<PortalStatus, 'isActive'>[]): boolean {
	return statuses.some((status) => status.isActive);
}

export function hasTerminalStatus(statuses: readonly PortalStatus[]): boolean {
	return statuses.some((status) => status.isTerminal);
}

// ---- Pesos da priorização (Card 7 / CONTRATO-BACKEND.md) ----

export const PRIORITIZATION_WEIGHT_MIN = 1;

export const PRIORITIZATION_WEIGHT_MAX = 10;

export const PRIORITIZATION_WEIGHT_STEP = 1;

// Valores aceitos para um peso — inteiros de 1 a 10.
export const ALLOWED_PRIORITIZATION_WEIGHTS: readonly number[] = (() => {
	const values: number[] = [];
	for (let value = PRIORITIZATION_WEIGHT_MIN; value <= PRIORITIZATION_WEIGHT_MAX; value += 1) {
		values.push(value);
	}
	return values;
})();

export function isValidPrioritizationWeight(value: unknown): value is number {
	return (
		typeof value === 'number' &&
		Number.isInteger(value) &&
		value >= PRIORITIZATION_WEIGHT_MIN &&
		value <= PRIORITIZATION_WEIGHT_MAX
	);
}

export function isValidPlatformName(value: string): boolean {
	const trimmed = value.trim();
	return trimmed.length > 0 && trimmed.length <= MAX_PLATFORM_NAME_LENGTH;
}

export function isValidProtocolMask(value: string): boolean {
	const trimmed = value.trim();
	return (
		trimmed.length > 0 &&
		trimmed.length <= MAX_PROTOCOL_MASK_LENGTH &&
		PROTOCOL_MASK_PATTERN.test(trimmed)
	);
}

export function isRequired(value: string): boolean {
	return value.trim().length > 0;
}

export function isValidEmail(value: string): boolean {
	return EMAIL_PATTERN.test(value);
}

export function isValidText(value: string): boolean {
	return TEXT_PATTERN.test(value);
}

export function parseNumber(value: number | string | null | undefined): number | null {
	if (value === null || value === undefined) {
		return null;
	}

	if (typeof value === 'number') {
		return Number.isFinite(value) ? value : null;
	}

	if (value.trim() === '') {
		return null;
	}

	const number = Number(value);

	return Number.isFinite(number) ? number : null;
}

export function isValidDate(value: string): boolean {
	if (!value) {
		return false;
	}

	const date = new Date(value);

	return !Number.isNaN(date.getTime());
}

export function isFutureOrToday(value: string, reference: string): boolean {
	return value >= reference;
}

// ---- Validação de payloads da API ----

// ISO 8601 UTC dos contratos (`2026-11-20T14:22:45.736Z`). `Date.parse` sozinho
// aceita formatos locais e datas inexistentes (`2026-02-30` vira 02/03): o
// formato é conferido por regex e a data, pela volta via `toISOString()`.
const ISO_UTC_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

export function isIsoDate(value: unknown): value is string {
	if (typeof value !== 'string' || !ISO_UTC_PATTERN.test(value)) return false;

	const time = Date.parse(value);
	if (Number.isNaN(time)) return false;

	// Compara até os segundos — a fração de milissegundos pode ter 1 a 3 dígitos.
	return new Date(time).toISOString().slice(0, 19) === value.slice(0, 19);
}

// Duração em milissegundos inteiros e não negativos, como nos contratos de tempo.
export function isDuration(value: unknown): value is number {
	return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

export const PROTOCOL_STRUCTURE_PATTERN = /^[A-Za-z0-9]{1,10}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/;

export function isProtocol(value: string): boolean {
	return PROTOCOL_STRUCTURE_PATTERN.test(value.trim());
}

export const PASSWORD_MIN_LENGTH = 8;

export const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

export const PASSWORD_REQUIREMENTS = ['Mínimo de 8 caracteres', 'Contém letras e números'] as const;

// ---- "Meus dados" (GET/PUT /users/me) ----
// Limites espelham o schema do backend (`UpdateProfileRequest.dto.ts` +
// `users.schema.ts`) para o formulário bloquear antes do request.
export const PROFILE_AREA_MAX_LENGTH = 100;

export const PROFILE_NAME_MAX_LENGTH = 60;

export const PROFILE_DESCRIPTION_MAX_LENGTH = 255;

export const PROFILE_FULL_NAME_MAX_LENGTH = 150;

export const PROFILE_DEPARTMENT_MAX_LENGTH = 100;

export const PROFILE_MANAGER_MAX_LENGTH = 150;

export const PROFILE_ADDITIONAL_CONTACT_MAX_LENGTH = 100;

export const PROFILE_JOB_TITLE_MAX_LENGTH = 100;

export const PROFILE_SPECIALTY_MAX_LENGTH = 100;

export const PROFILE_NOTES_MAX_LENGTH = 500;

// Mesma regra do `uploadAvatar` do backend (jpeg/png, até 2MB).
export const PROFILE_AVATAR_MAX_BYTES = 2 * 1024 * 1024;

export const PROFILE_AVATAR_EXTENSIONS: readonly string[] = ['.jpg', '.jpeg', '.png'];

export const PROFILE_AVATAR_KINDS: readonly string[] = ['image/jpeg', 'image/png'];

export function isValidProfileAvatar(file: File): boolean {
	const extension = '.' + (file.name.split('.').pop() ?? '').toLowerCase();

	return (
		PROFILE_AVATAR_EXTENSIONS.includes(extension) &&
		PROFILE_AVATAR_KINDS.includes(file.type) &&
		file.size <= PROFILE_AVATAR_MAX_BYTES
	);
}
export const SLA_HOURS_MIN = 0.25;
export const SLA_HOURS_MAX = 999;
export const SLA_JUSTIFICATION_MAX_LENGTH = 1000;
export const SLA_DEV_MIN_HOURS = 4;
export const SLA_DEV_MAX_HOURS = 160;
export const SLA_DEV_DEFAULT_HOURS = 40;

export function isValidSlaHours(value: unknown): value is number {
	return (
		typeof value === 'number' &&
		Number.isFinite(value) &&
		value >= SLA_HOURS_MIN &&
		value <= SLA_HOURS_MAX
	);
}

function isNoSlaHours(value: unknown): boolean {
	return value === 0 || value === null || value === undefined;
}

export function isValidSlaJustification(value: unknown): value is string {
	return (
		typeof value === 'string' &&
		value.trim().length > 0 &&
		value.trim().length <= SLA_JUSTIFICATION_MAX_LENGTH
	);
}

export function isValidSlaDevelopmentParams(
	value: unknown
): value is { minHours: number; defaultHours: number; maxHours: number } {
	if (typeof value !== 'object' || value === null) return false;
	const v = value as Record<string, unknown>;
	const min = v.minHours;
	const def = v.defaultHours;
	const max = v.maxHours;
	return (
		typeof min === 'number' &&
		Number.isInteger(min) &&
		typeof def === 'number' &&
		Number.isInteger(def) &&
		typeof max === 'number' &&
		Number.isInteger(max) &&
		min >= SLA_DEV_MIN_HOURS &&
		def >= SLA_DEV_MIN_HOURS &&
		max <= SLA_DEV_MAX_HOURS &&
		min <= def &&
		def <= max
	);
}

function isValidMatrixValues(value: unknown): boolean {
	if (typeof value !== 'object' || value === null) return false;
	const v = value as Record<string, unknown>;
	return SLA_PRIORITIES.every((p) => isValidSlaHours(v[p]));
}

function hasNoActiveMatrixValues(value: unknown): boolean {
	if (typeof value !== 'object' || value === null) return true;
	const v = value as Record<string, unknown>;
	return SLA_PRIORITIES.every((p) => isNoSlaHours(v[p]));
}

export function isValidSlaMatrix(
	matrix: unknown,
	slaEnabled: unknown
): { valid: boolean; message?: string } {
	if (typeof matrix !== 'object' || matrix === null)
		return { valid: false, message: 'Matriz de SLA inválida.' };
	if (typeof slaEnabled !== 'object' || slaEnabled === null)
		return { valid: false, message: 'Configuração de etapas inválida.' };
	const m = matrix as Record<string, unknown>;
	const e = slaEnabled as Record<string, unknown>;

	for (const stage of ['assignment', 'triage', 'mapping', 'homologation', 'development'] as const) {
		if (typeof e[stage] !== 'boolean')
			return { valid: false, message: 'Configuração de etapas inválida.' };
	}

	const assignment = m.assignment;
	if (typeof assignment !== 'object' || assignment === null)
		return { valid: false, message: 'Matriz de distribuição inválida.' };
	const a = assignment as Record<string, unknown>;

	if (e.assignment) {
		if (!isValidMatrixValues(a.triage) || !isValidMatrixValues(a.mapping)) {
			return {
				valid: false,
				message: 'Preencha as metas de distribuição para as quatro prioridades.'
			};
		}
	}

	for (const stage of ['triage', 'mapping', 'homologation'] as const) {
		if (e[stage] && !isValidMatrixValues(m[stage])) {
			const label =
				stage === 'triage' ? 'triagem' : stage === 'mapping' ? 'mapeamento' : 'homologação';
			return { valid: false, message: `Preencha as metas de ${label} para as quatro prioridades.` };
		}
	}

	// slaEnabled=false sem meta ativa: quando desabilitado, não deve haver meta ativa no payload.
	if (!e.assignment) {
		if (!hasNoActiveMatrixValues(a.triage) || !hasNoActiveMatrixValues(a.mapping)) {
			return {
				valid: false,
				message: 'Etapa de distribuição desabilitada não pode ter meta ativa.'
			};
		}
	}
	for (const stage of ['triage', 'mapping', 'homologation'] as const) {
		if (!e[stage] && !hasNoActiveMatrixValues(m[stage])) {
			const label =
				stage === 'triage' ? 'triagem' : stage === 'mapping' ? 'mapeamento' : 'homologação';
			return { valid: false, message: `Etapa de ${label} desabilitada não pode ter meta ativa.` };
		}
	}

	return { valid: true };
}

export function isValidSlaStageEnabled(
	value: unknown
): value is Record<'assignment' | 'triage' | 'mapping' | 'homologation' | 'development', boolean> {
	if (typeof value !== 'object' || value === null) return false;
	const v = value as Record<string, unknown>;
	return ['assignment', 'triage', 'mapping', 'homologation', 'development'].every(
		(k) => typeof v[k] === 'boolean'
	);
}

export const SLA_ALERT_THRESHOLD_MIN = 1;
export const SLA_ALERT_THRESHOLD_MAX = 100;

const SLA_TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
const SLA_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export function isValidSlaTime(value: unknown): value is string {
	return typeof value === 'string' && SLA_TIME_PATTERN.test(value);
}

export function isValidSlaInterval(value: unknown): boolean {
	if (typeof value !== 'object' || value === null) return false;
	const v = value as Record<string, unknown>;
	if (
		typeof v.weekday !== 'number' ||
		!Number.isInteger(v.weekday) ||
		v.weekday < 1 ||
		v.weekday > 7 ||
		!isValidSlaTime(v.startTime) ||
		!isValidSlaTime(v.endTime)
	) {
		return false;
	}
	return v.startTime < v.endTime;
}

/**
 * Fuso IANA conhecido pelo runtime (mesma checagem do backend#344, que
 * canonicaliza via Intl): texto livre que não é um fuso IANA é rejeitado
 * já no cliente, em vez de voltar como erro 400 genérico do servidor.
 */
export function isValidSlaTimezone(value: unknown): value is string {
	if (typeof value !== 'string' || value.trim().length === 0 || value.trim() === 'Factory') {
		return false;
	}
	try {
		new Intl.DateTimeFormat('en-US', { timeZone: value.trim() });
		return true;
	} catch {
		return false;
	}
}

export function isSlaFederationUnit(value: unknown): value is SlaFederationUnit {
	return (
		typeof value === 'string' && Object.hasOwn(SLA_FEDERATION_UNITS, value.trim().toUpperCase())
	);
}

/**
 * Formato fechado do `scopeValue` por escopo (backend#344): `null` no
 * nacional, UF de duas letras no estadual (caixa-insensível; a normalização
 * para maiúsculas acontece no salvamento) e código IBGE de 7 dígitos com
 * prefixo de UF válido no municipal.
 */
export function isValidSlaHolidayScopeValue(scope: unknown, scopeValue: unknown): boolean {
	if (scope === 'national') return scopeValue === null;
	if (scope === 'state') return isSlaFederationUnit(scopeValue);
	if (scope === 'municipal') {
		return (
			typeof scopeValue === 'string' &&
			/^\d{7}$/.test(scopeValue) &&
			SLA_IBGE_UF_PREFIXES.has(scopeValue.slice(0, 2))
		);
	}
	return false;
}

export function isValidSlaHolidayDate(value: unknown): value is string {
	if (typeof value !== 'string' || !SLA_DATE_PATTERN.test(value)) return false;
	const [year, month, day] = value.split('-').map(Number);
	const date = new Date(Date.UTC(year, month - 1, day));
	return (
		date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
	);
}

export function isValidSlaCalendar(value: unknown): { valid: boolean; message?: string } {
	if (typeof value !== 'object' || value === null) {
		return { valid: false, message: 'Calendário de atendimento inválido.' };
	}
	const calendar = value as Record<string, unknown>;

	if (!isValidSlaTimezone(calendar.timezone)) {
		return {
			valid: false,
			message: 'Informe um fuso horário IANA válido para o calendário (ex.: America/Sao_Paulo).'
		};
	}

	if (!Array.isArray(calendar.intervals) || calendar.intervals.length === 0) {
		return { valid: false, message: 'Informe ao menos um intervalo de atendimento.' };
	}

	const seenIntervals = new Set<string>();
	for (const interval of calendar.intervals) {
		if (!isValidSlaInterval(interval)) {
			return {
				valid: false,
				message: 'Intervalo inválido. Use weekday de 1 a 7 e HH:MM com início antes do fim.'
			};
		}
		const i = interval as Record<string, unknown>;
		const key = `${i.weekday}:${i.startTime}`;
		if (seenIntervals.has(key)) {
			return { valid: false, message: 'Há intervalos de expediente duplicados.' };
		}
		seenIntervals.add(key);
	}

	if (!Array.isArray(calendar.holidays)) {
		return { valid: false, message: 'Lista de feriados inválida.' };
	}

	const seenHolidays = new Set<string>();
	for (const holiday of calendar.holidays) {
		if (typeof holiday !== 'object' || holiday === null) {
			return { valid: false, message: 'Feriado inválido.' };
		}
		const h = holiday as Record<string, unknown>;
		if (!isValidSlaHolidayDate(h.date)) {
			return {
				valid: false,
				message: 'Data de feriado inválida. Use uma data concreta (AAAA-MM-DD).'
			};
		}
		if (!SLA_HOLIDAY_SCOPES.includes(h.scope as SlaHolidayScope)) {
			return { valid: false, message: 'Abrangência do feriado inválida.' };
		}
		if (typeof h.name !== 'string' || h.name.trim().length === 0 || h.name.length > 500) {
			return { valid: false, message: 'Nomeie cada feriado cadastrado.' };
		}
		if (!isValidSlaHolidayScopeValue(h.scope, h.scopeValue)) {
			return {
				valid: false,
				message:
					h.scope === 'national'
						? 'Feriado nacional não deve informar abrangência.'
						: h.scope === 'state'
							? 'Feriado estadual exige uma UF válida (ex.: SP).'
							: 'Feriado municipal exige o código IBGE do município (7 dígitos).'
			};
		}
		if (
			h.description !== null &&
			h.description !== undefined &&
			(typeof h.description !== 'string' || h.description.length > 500)
		) {
			return { valid: false, message: 'Descrição do feriado inválida.' };
		}
		const normalizedScopeValue =
			typeof h.scopeValue === 'string' ? h.scopeValue.trim().toUpperCase() : '';
		const key = `${h.date}:${h.scope}:${normalizedScopeValue}`;
		if (seenHolidays.has(key)) {
			return { valid: false, message: 'Há feriados duplicados para a mesma data e abrangência.' };
		}
		seenHolidays.add(key);
	}

	return { valid: true };
}

export function isValidSlaConsumptionTriggers(value: unknown): {
	valid: boolean;
	message?: string;
} {
	if (!Array.isArray(value)) {
		return { valid: false, message: 'Gatilhos de consumo inválidos.' };
	}

	const seen = new Set<string>();
	for (const trigger of value) {
		if (typeof trigger !== 'object' || trigger === null) {
			return { valid: false, message: 'Gatilho de consumo inválido.' };
		}
		const t = trigger as Record<string, unknown>;
		if (!SLA_STAGES.includes(t.stageKey as SlaStageKey)) {
			return { valid: false, message: 'Etapa do gatilho de consumo inválida.' };
		}
		if (
			typeof t.thresholdPercent !== 'number' ||
			!Number.isInteger(t.thresholdPercent) ||
			t.thresholdPercent < SLA_ALERT_THRESHOLD_MIN ||
			t.thresholdPercent > SLA_ALERT_THRESHOLD_MAX
		) {
			return {
				valid: false,
				message: `Cada limiar deve ser um inteiro entre ${SLA_ALERT_THRESHOLD_MIN}% e ${SLA_ALERT_THRESHOLD_MAX}%.`
			};
		}
		const key = `${t.stageKey}-${t.thresholdPercent}`;
		if (seen.has(key)) {
			return { valid: false, message: 'Há limiares duplicados para a mesma etapa.' };
		}
		seen.add(key);
	}

	return { valid: true };
}
