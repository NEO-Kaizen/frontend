/**
 * Ids e nomes dos Perfis base compartilhados entre os mocks de sessão
 * (`auth.mock`) e de catálogo (`profiles.mock`). Os ids são estáveis e vêm do
 * contrato do backend; os rótulos são exibidos a partir do nome real do Perfil,
 * sem derivação por usuário ou por chave de sessão.
 */
export const BASE_PROFILE_IDS = {
	Solicitante: '1',
	Analista: '2',
	Visualizador: '3',
	Administrador: '4',
	'Admin Root': '5'
} as const;

/** Referência canônica do Perfil-base de leitura, usada em sessão e snapshots. */
export const VISUALIZADOR_PROFILE = {
	id: BASE_PROFILE_IDS.Visualizador,
	name: 'Visualizador'
} as const;
