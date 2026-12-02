import { ROOT_PROFILE_LABEL } from '$lib/utils/profile-labels';

/**
 * Ids dos perfis base, compartilhados pelos mocks de sessão (`auth.mock`) e de
 * catálogo (`profiles.mock`). Fonte única: a sessão resolve o perfil pelo nome
 * do usuário e o catálogo usa os mesmos ids.
 */
export const BASE_PROFILE_IDS = {
	Solicitante: '1',
	Analista: '2',
	Gestor: '3',
	Administrador: '4',
	[ROOT_PROFILE_LABEL]: '5'
} as const;
