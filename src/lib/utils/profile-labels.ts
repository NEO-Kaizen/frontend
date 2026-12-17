import type { Profile } from '$lib/types/profile';
import type { PermissionCustody } from '$lib/types/permission';

/** Rótulos de custódia usados na tabela e no editor de perfis. */
export const custodyLabels: Record<PermissionCustody, string> = {
	global: 'Global',
	own: 'Próprio',
	assigned: 'Atribuído',
	all: 'Todos'
};

/**
 * Nome exibido para o perfil de sistema (Root). O nome técnico pode chegar
 * como "Admin Root" por compatibilidade, mas a interface usa um termo acessível.
 */
export const ROOT_PROFILE_LABEL = 'Gestor Administrador';

/** Nome técnico legado, aceito ainda em sessões e mocks antigos. */
export const LEGACY_ROOT_PROFILE_LABEL = 'Admin Root';

/** Rótulo neutro para payloads de sessão sem nome de Perfil. */
export const UNNAMED_PROFILE_LABEL = 'Perfil sem nome';

const LEGACY_ROOT_PROFILE_NAMES = new Set([LEGACY_ROOT_PROFILE_LABEL.toLocaleLowerCase('pt-BR')]);

// ID do Perfil Administrador no ambiente atual. O backend não garante que este
// número seja estável entre instalações; perfis customizados não são incluídos.
export const ADMINISTRATOR_PROFILE_ID = '3';

export function isAdministratorProfile(
	profile: { id: string; name?: string } | null | undefined
): boolean {
	return profile?.id === ADMINISTRATOR_PROFILE_ID;
}

/**
 * Resolve o nome de exibição de um perfil. A identificação do perfil de
 * sistema continua vindo de `isRoot`; nomes legados são apenas normalizados
 * para leitura, sem alterar o contrato da API.
 */
export function profileDisplayName(profile: Pick<Profile, 'name' | 'isRoot'>): string {
	const name = profile.name.trim();
	if (profile.isRoot && LEGACY_ROOT_PROFILE_NAMES.has(name.toLocaleLowerCase('pt-BR'))) {
		return ROOT_PROFILE_LABEL;
	}

	return name || UNNAMED_PROFILE_LABEL;
}
