import { dev } from '$app/environment';
import { UNNAMED_PROFILE_LABEL } from '$lib/utils/profile-labels';
import type { SessionInfo, SessionUser } from '$lib/types/auth';
import {
	isAllowedPermissionCustody,
	isPermissionCustody,
	isPermissionKey,
	type Permission,
	type PermissionCustody,
	type PermissionKey
} from '$lib/types/permission';

export function sanitizeSessionUser(raw: unknown): SessionUser | null {
	const source = isRecord(raw) ? raw : {};
	const id = readString(source.id)?.trim();
	const email = readString(source.email)?.trim();

	if (!id || !email) return null;

	const legacyRoleName = readString(source.role)?.trim() || null;
	const profileName = readProfileName(source.profile);
	const profileIsRoot = readProfileIsRoot(source.profile);
	const isRoot = profileIsRoot === true;

	if (!legacyRoleName && !profileName && dev) {
		// Contrato de sessão incompleto: nem `role` legado nem `profile.name`.
		console.warn(`[session] payload sem role/profile.name; usando "${UNNAMED_PROFILE_LABEL}".`, {
			keys: Object.keys(source)
		});
	}

	if (profileIsRoot === null && dev) {
		// O contrato exige `profile.isRoot`; sem ele ninguém é Root na UI.
		console.warn('[session] payload sem profile.isRoot; ator tratado como não Root.', {
			keys: Object.keys(source)
		});
	}

	const session = sanitizeSessionInfo(source.session);

	return {
		id,
		name: readString(source.name) ?? '',
		email,
		avatarUrl: readString(source.avatarUrl),
		profile: {
			id: readProfileId(source.profile) ?? '',
			name: profileName ?? legacyRoleName ?? UNNAMED_PROFILE_LABEL,
			isRoot
		},
		isRoot,
		mustChangePassword: source.mustChangePassword === true,
		permissions: sanitizePermissions(source.permissions),
		...(session ? { session } : {})
	};
}

export function sanitizeSessionInfo(raw: unknown): SessionInfo | null {
	if (!isRecord(raw)) return null;

	const idleTimeoutSeconds = readPositiveInteger(raw.idleTimeoutSeconds);
	const warningBeforeSeconds = readNonNegativeInteger(raw.warningBeforeSeconds);

	if (idleTimeoutSeconds === null || warningBeforeSeconds === null) return null;
	if (warningBeforeSeconds > idleTimeoutSeconds) return null;

	const expiresAt = readIsoDate(raw.expiresAt);
	const serverTime = readIsoDate(raw.serverTime);

	if (!expiresAt || !serverTime) return null;

	return { idleTimeoutSeconds, warningBeforeSeconds, expiresAt, serverTime };
}

export function sanitizeSessionPayload(raw: unknown): SessionInfo | null {
	if (isRecord(raw) && raw.session !== undefined) {
		return sanitizeSessionInfo(raw.session);
	}

	return sanitizeSessionInfo(raw);
}

function sanitizePermissions(raw: unknown): Permission[] {
	if (!Array.isArray(raw)) return [];

	const seen = new Set<string>();
	const permissions: Permission[] = [];

	for (const item of raw) {
		if (!isRecord(item)) continue;
		if (typeof item.key !== 'string' || !item.key || !isPermissionCustody(item.custody)) continue;
		// Chave conhecida com vínculo incoerente é dado inválido e cai. Chave
		// desconhecida (ex.: concedida por um backend mais novo que este
		// frontend) é PRESERVADA: descartá-la quebra silenciosamente a
		// contenção de autoridade da UI (#414). O backend é a autoridade final
		// e revalida cada chave no servidor; o tipo `PermissionKey` aqui é só
		// o catálogo conhecido pelo frontend.
		if (isPermissionKey(item.key) && !isAllowedPermissionCustody(item.key, item.custody)) continue;

		const signature = `${item.key}:${item.custody}`;
		if (seen.has(signature)) continue;
		seen.add(signature);

		permissions.push({
			key: item.key as PermissionKey,
			custody: item.custody as PermissionCustody
		});
	}

	return permissions;
}

function readString(value: unknown): string | null {
	return typeof value === 'string' ? value : null;
}

function readPositiveInteger(value: unknown): number | null {
	if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) return null;
	return value;
}

function readNonNegativeInteger(value: unknown): number | null {
	if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) return null;
	return value;
}

// O contrato é ISO 8601 com offset explícito (UTC na prática). `Date.parse`
// aceita date-only e strings sem timezone, que seriam interpretadas no fuso
// local e deslocariam o deadline.
const ISO_DATE_WITH_TIMEZONE =
	/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function readIsoDate(value: unknown): string | null {
	if (typeof value !== 'string' || !ISO_DATE_WITH_TIMEZONE.test(value)) return null;
	return Number.isNaN(Date.parse(value)) ? null : value;
}

// O `/auth/me` entrega `profile: { id, name, isRoot }`; o `role` legado só é
// usado como fallback de nome, nunca para autorização.
function readProfileName(value: unknown): string | null {
	if (!isRecord(value)) return null;
	return readString(value.name)?.trim() || null;
}

function readProfileId(value: unknown): string | null {
	if (!isRecord(value)) return null;
	return readString(value.id)?.trim() || null;
}

function readProfileIsRoot(value: unknown): boolean | null {
	if (!isRecord(value) || typeof value.isRoot !== 'boolean') return null;
	return value.isRoot;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}
