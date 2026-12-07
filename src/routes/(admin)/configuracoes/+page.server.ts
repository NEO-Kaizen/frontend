import {
	loadDuplicateDetectionStrict,
	loadPortalConfigStrict
} from '$lib/config/portal-config.service';
import { guardAny, hasAny } from '$lib/services/access.service';
import { PORTAL_ACCESS_KEYS } from '$lib/types/permission';
import type { PageServerLoad } from './$types';

// Leitura autoritativa da configuração para a tela de admin: o `hooks.server`
// alimenta o layout com fallback para defaults (a app pública precisa continuar
// utilizável), mas aqui a falha do GET precisa ser visível. Em sucesso, o
// `portalConfig` retornado sombreia o do layout com o dado real; em falha,
// nenhum `portalConfig` é retornado (vale o do layout) e a flag
// `portalConfigLoadError` bloqueia edição/salvamento nos cards.
export const load: PageServerLoad = async ({ locals, url, fetch }) => {
	guardAny(PORTAL_ACCESS_KEYS, locals.user, url.pathname);

	// A configuração de duplicidade não faz parte da projeção pública. Só é
	// buscada por quem tem a chave da seção; sem a chave, o card não aparece.
	const canReadDuplicates = hasAny(['portal_setting:read', 'portal_setting:manage'], locals.user);

	const [result, duplicateResult] = await Promise.all([
		loadPortalConfigStrict(fetch),
		canReadDuplicates ? loadDuplicateDetectionStrict(fetch) : Promise.resolve(null)
	]);

	const portalConfigResult = result.ok
		? { portalConfig: result.data, portalConfigLoadError: null }
		: { portalConfigLoadError: result.error };

	return {
		...portalConfigResult,
		duplicateDetection: duplicateResult?.ok ? duplicateResult.data : null,
		duplicateDetectionLoadError:
			duplicateResult && !duplicateResult.ok ? duplicateResult.error : null
	};
};
