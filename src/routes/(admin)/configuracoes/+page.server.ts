import {
	loadDuplicateDetectionStrict,
	loadPortalConfigStrict
} from '$lib/config/portal-config.service';
import { loadSlaPolicyStrict } from '$lib/config/sla-policy.service';
import { guardAny, hasAny } from '$lib/services/access.service';
import { PORTAL_ACCESS_KEYS } from '$lib/types/permission';
import type { PageServerLoad } from './$types';

// Leitura autoritativa da configura��ǜo para a tela de admin: o `hooks.server`
// alimenta o layout com fallback para defaults (a app pǧblica precisa continuar
// utilizǭvel), mas aqui a falha do GET precisa ser vis��vel. Em sucesso, o
// `portalConfig` retornado sombreia o do layout com o dado real; em falha,
// nenhum `portalConfig` Ǹ retornado (vale o do layout) e a flag
// `portalConfigLoadError` bloqueia edi��ǜo/salvamento nos cards.
export const load: PageServerLoad = async ({ locals, url, fetch }) => {
	guardAny(PORTAL_ACCESS_KEYS, locals.user, url.pathname);

	// A configura��ǜo de duplicidade nǜo faz parte da proje��ǜo pǧblica. S�� Ǹ
	// buscada por quem tem a chave da se��ǜo; sem a chave, o card nǜo aparece.
	const canReadDuplicates = hasAny(['portal_setting:read', 'portal_setting:manage'], locals.user);
	const canReadSlaPolicy = hasAny(['sla_policy:read', 'sla_policy:manage'], locals.user);

	const [result, duplicateResult, slaResult] = await Promise.all([
		loadPortalConfigStrict(fetch),
		canReadDuplicates ? loadDuplicateDetectionStrict(fetch) : Promise.resolve(null),
		canReadSlaPolicy ? loadSlaPolicyStrict(fetch) : Promise.resolve(null)
	]);

	const portalConfigResult = result.ok
		? { portalConfig: result.data, portalConfigLoadError: null }
		: { portalConfigLoadError: result.error };

	return {
		...portalConfigResult,
		duplicateDetection: duplicateResult?.ok ? duplicateResult.data : null,
		duplicateDetectionLoadError:
			duplicateResult && !duplicateResult.ok ? duplicateResult.error : null,
		slaPolicy: slaResult?.ok ? slaResult.data : null,
		slaPolicyLoadError: slaResult && !slaResult.ok ? slaResult.error : null
	};
};
