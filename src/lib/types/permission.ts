export const PERMISSION_KEYS = [
	'request:create',
	'request:track',
	'request:read',
	'request:write',
	'request:assign',
	'request:status_change',
	'request:status_override',
	'request:sla_pause',
	'queue:read',
	'queue:export',
	'reports:read',
	'triage:read',
	'triage:write',
	'mapping:read',
	'mapping:write',
	'prioritization:write',
	'pending_item:read',
	'pending_item:write',
	'pending_item:review',
	'pending_item:respond',
	'internal_note:read',
	'internal_note:write',
	'conversation:read',
	'conversation:write',
	'conversation:reply',
	'audit:read',
	'assignee_directory:read',
	'user:read',
	'user:manage',
	'profile:read',
	'profile:manage',
	'theme:read',
	'theme:manage',
	'category:read',
	'category:manage',
	'status:read',
	'status:manage',
	'portal_setting:read',
	'portal_setting:manage',
	'prioritization_config:read',
	'prioritization_config:manage',
	'sla_policy:read',
	'sla_policy:manage'
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];

export const PERMISSION_CUSTODIES = ['global', 'own', 'assigned', 'all'] as const;

export type PermissionCustody = (typeof PERMISSION_CUSTODIES)[number];

export interface Permission {
	key: PermissionKey;
	custody: PermissionCustody;
}

export const GLOBAL_PERMISSION_KEYS = [
	'request:create',
	'request:status_override',
	'reports:read',
	'assignee_directory:read',
	'user:read',
	'user:manage',
	'profile:read',
	'profile:manage',
	'theme:read',
	'theme:manage',
	'category:read',
	'category:manage',
	'status:read',
	'status:manage',
	'portal_setting:read',
	'portal_setting:manage',
	'prioritization_config:read',
	'prioritization_config:manage',
	'sla_policy:read',
	'sla_policy:manage'
] as const satisfies readonly PermissionKey[];

export const OPERATIONAL_AREA_KEYS = [
	'request:read',
	'request:write',
	'request:assign',
	'request:status_change',
	'request:status_override',
	'request:sla_pause',
	'queue:read',
	'queue:export',
	'reports:read',
	'triage:read',
	'triage:write',
	'mapping:read',
	'mapping:write',
	'prioritization:write',
	'pending_item:read',
	'pending_item:write',
	'pending_item:review',
	'internal_note:read',
	'internal_note:write',
	'conversation:read',
	'conversation:write',
	'audit:read',
	'assignee_directory:read',
	'user:read',
	'user:manage',
	'profile:read',
	'profile:manage'
] as const satisfies readonly PermissionKey[];

// A busca global redireciona para a fila somente com acesso a ela; chaves
// administrativas não implicam `queue:read` (guard de `(admin)/fila`).
export const QUEUE_SEARCH_KEYS = ['queue:read'] as const satisfies readonly PermissionKey[];

export const SELF_SERVICE_KEYS = [
	'request:create',
	'request:track',
	'pending_item:respond',
	'conversation:reply'
] as const satisfies readonly PermissionKey[];

export const PORTAL_READ_KEYS = [
	'theme:read',
	'category:read',
	'status:read',
	'portal_setting:read',
	'prioritization_config:read'
] as const satisfies readonly PermissionKey[];

export const PORTAL_MANAGE_KEYS = [
	'theme:manage',
	'category:manage',
	'status:manage',
	'portal_setting:manage',
	'prioritization_config:manage'
] as const satisfies readonly PermissionKey[];

// Política de SLA fora dos conjuntos de portal: nenhum perfil ganha
// sla_policy:* por inferência a partir de PORTAL_READ/MANAGE_KEYS (ex.: perfil
// customizado de leitura de portal). As chaves entram explicitamente nos
// guards da página de Configurações, ao lado de PORTAL_ACCESS_KEYS.
export const SLA_POLICY_ACCESS_KEYS = [
	'sla_policy:read',
	'sla_policy:manage'
] as const satisfies readonly PermissionKey[];

export const PORTAL_ACCESS_KEYS = [
	...PORTAL_READ_KEYS,
	...PORTAL_MANAGE_KEYS
] as const satisfies readonly PermissionKey[];

export function isPermissionKey(value: unknown): value is PermissionKey {
	return typeof value === 'string' && (PERMISSION_KEYS as readonly string[]).includes(value);
}

export function isPermissionCustody(value: unknown): value is PermissionCustody {
	return typeof value === 'string' && (PERMISSION_CUSTODIES as readonly string[]).includes(value);
}

export function isAllowedPermissionCustody(
	key: PermissionKey,
	custody: PermissionCustody
): boolean {
	if ((GLOBAL_PERMISSION_KEYS as readonly string[]).includes(key)) return custody === 'global';
	if ((SELF_SERVICE_KEYS as readonly string[]).includes(key)) return custody === 'own';
	return custody === 'assigned' || custody === 'all';
}
