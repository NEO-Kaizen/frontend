import { describe, expect, it } from 'vitest';
import { PERMISSION_UI } from '$lib/services/profiles/permission-ui';
import { isAllowedPermissionCustody, isPermissionKey, PERMISSION_KEYS } from './permission';

// Espelho do catálogo do backend (src/shared/catalog/permissionCatalog.ts no
// repo backend), que é a fonte da verdade das chaves. Se o backend adicionar
// ou remover uma chave, esta lista precisa ser atualizada junto — o teste
// abaixo falha nas duas direções (comparação como conjunto: a ordem da lista
// do frontend é cosmética e já diverge do catálogo no trio `conversation:*`).
// Regressão #414: `request:sla_pause` existia no backend mas não aqui, e o
// sanitizador de sessão descartava a concessão silenciosamente.
const BACKEND_CATALOG_KEYS = [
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
	'conversation:read',
	'conversation:write',
	'conversation:reply',
	'sla_policy:read',
	'sla_policy:manage'
] as const;

describe('PERMISSION_KEYS — paridade com o catálogo do backend (#414)', () => {
	it('contém exatamente as chaves do catálogo do backend (como conjunto)', () => {
		expect([...PERMISSION_KEYS].sort()).toEqual([...BACKEND_CATALOG_KEYS].sort());
	});

	it('reconhece request:sla_pause como chave custodial assigned/all', () => {
		expect(isPermissionKey('request:sla_pause')).toBe(true);
		expect(isAllowedPermissionCustody('request:sla_pause', 'assigned')).toBe(true);
		expect(isAllowedPermissionCustody('request:sla_pause', 'all')).toBe(true);
		expect(isAllowedPermissionCustody('request:sla_pause', 'global')).toBe(false);
		expect(isAllowedPermissionCustody('request:sla_pause', 'own')).toBe(false);
	});

	it('toda chave tem rótulo e descrição em PERMISSION_UI', () => {
		for (const key of PERMISSION_KEYS) {
			expect(PERMISSION_UI[key]?.label, key).toBeTruthy();
			expect(PERMISSION_UI[key]?.description, key).toBeTruthy();
		}
	});
});
