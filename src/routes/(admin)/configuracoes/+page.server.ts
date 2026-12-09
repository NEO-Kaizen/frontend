import {
	loadDuplicateDetectionStrict,
	loadPortalConfigStrict
} from '$lib/config/portal-config.service';
import { loadSlaPolicyHistory, loadSlaPolicyStrict } from '$lib/config/sla-policy.service';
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

	// Cada seção é buscada apenas por quem tem a chave correspondente; sem a
	// chave, o card não aparece e nenhuma requisição é feita.
	const canReadPortalConfig = hasAny(['portal_setting:read', 'portal_setting:manage'], locals.user);
	const canReadDuplicates = hasAny(['portal_setting:read', 'portal_setting:manage'], locals.user);
	const canReadSlaPolicy = hasAny(['sla_policy:read', 'sla_policy:manage'], locals.user);

	const [portalResult, duplicateResult, slaResult, slaHistoryResult] = await Promise.all([
		canReadPortalConfig ? loadPortalConfigStrict(fetch) : Promise.resolve(null),
		canReadDuplicates ? loadDuplicateDetectionStrict(fetch) : Promise.resolve(null),
		canReadSlaPolicy ? loadSlaPolicyStrict(fetch) : Promise.resolve(null),
		canReadSlaPolicy ? loadSlaPolicyHistory({}, fetch) : Promise.resolve(null)
	]);

	const portalConfigResult =
		portalResult?.ok === true
			? { portalConfig: portalResult.data, portalConfigLoadError: null }
			: portalResult && !portalResult.ok
				? { portalConfigLoadError: portalResult.error }
				: {};

	return {
		...portalConfigResult,
		duplicateDetection: duplicateResult?.ok ? duplicateResult.data : null,
		duplicateDetectionLoadError:
			duplicateResult && !duplicateResult.ok ? duplicateResult.error : null,
		slaPolicy: slaResult?.ok ? slaResult.data : null,
		slaPolicyLoadError: slaResult && !slaResult.ok ? slaResult.error : null,
		slaPolicyVersions: slaHistoryResult?.ok ? slaHistoryResult.data.items : [],
		slaPolicyHistoryLoadError:
			slaHistoryResult && !slaHistoryResult.ok ? slaHistoryResult.error : null
	};
};
