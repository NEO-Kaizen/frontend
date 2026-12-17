import { ROOT_PROFILE_LABEL } from '$lib/utils/profile-labels';

/**
 * Ids e nomes dos Perfis base compartilhados entre os mocks de sessão
 * (`auth.mock`) e de catálogo (`profiles.mock`). Os IDs refletem o banco usado
 * pelos mocks de desenvolvimento; migrations/seeds do backend não fixam esses
 * valores como contrato estável. Os rótulos vêm do nome real do Perfil.
 */
export const BASE_PROFILE_IDS = {
	Solicitante: '1',
	Analista: '2',
	Administrador: '3',
	Visualizador: '4',
	'Admin Root': '5'
} as const;

/** Referência canônica do Perfil-base de leitura, usada em sessão e snapshots. */
export const VISUALIZADOR_PROFILE = {
	id: BASE_PROFILE_IDS.Visualizador,
	name: 'Visualizador'
} as const;

/**
 * Referência canônica do Perfil de sistema. O rótulo amigável é decisão de
 * apresentação registrada na ADR 0002; a autorização usa apenas `isRoot`.
 */
export const ROOT_PROFILE = {
	id: BASE_PROFILE_IDS['Admin Root'],
	name: ROOT_PROFILE_LABEL,
	isRoot: true
} as const;
