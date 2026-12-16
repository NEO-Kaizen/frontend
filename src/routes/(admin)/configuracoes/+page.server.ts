import {
	loadDuplicateDetectionStrict,
	loadPortalConfigStrict
} from '$lib/config/portal-config.service';
import {
	isSlaVersionId,
	loadSlaPolicyHistory,
	loadSlaPolicyStrict,
	loadSlaPolicyVersionDetail,
	parseSlaPolicyHistoryQuery
} from '$lib/config/sla-policy.service';
import { guardAny, hasAny } from '$lib/services/access.service';
import { PORTAL_ACCESS_KEYS, SLA_POLICY_ACCESS_KEYS } from '$lib/types/permission';
import { isAdministratorProfile } from '$lib/utils/profile-labels';
import type { PageServerLoad } from './$types';

// Leitura autoritativa da configuração para a tela de admin: o `hooks.server`
// alimenta o layout com fallback para defaults (a app pública precisa continuar
// utilizável), mas aqui a falha do GET precisa ser visível. Em sucesso, o
// `portalConfig` retornado sombreia o do layout com o dado real; em falha,
// nenhum `portalConfig` é retornado (vale o do layout) e a flag
// `portalConfigLoadError` bloqueia edição/salvamento nos cards.
export const load: PageServerLoad = async ({ locals, url, fetch }) => {
	guardAny([...PORTAL_ACCESS_KEYS, ...SLA_POLICY_ACCESS_KEYS], locals.user, url.pathname);

	// Cada seção é buscada apenas por quem tem a chave correspondente; sem a
	// chave, o card não aparece e nenhuma requisição é feita.
	const canReadPortalConfig = hasAny(['portal_setting:read', 'portal_setting:manage'], locals.user);
	const canReadSlaPolicy = hasAny(['sla_policy:read', 'sla_policy:manage'], locals.user);

	const historyQuery = parseSlaPolicyHistoryQuery(url.searchParams);
	const requestedVersionId = url.searchParams.get('versao');
	const versionId = isSlaVersionId(requestedVersionId) ? requestedVersionId : null;

	const [portalResult, duplicateResult, slaResult, slaHistoryResult, slaDetailResult] =
		await Promise.all([
			canReadPortalConfig ? loadPortalConfigStrict(fetch) : Promise.resolve(null),
			canReadPortalConfig ? loadDuplicateDetectionStrict(fetch) : Promise.resolve(null),
			canReadSlaPolicy ? loadSlaPolicyStrict(fetch) : Promise.resolve(null),
			canReadSlaPolicy ? loadSlaPolicyHistory(historyQuery, fetch) : Promise.resolve(null),
			canReadSlaPolicy && versionId
				? loadSlaPolicyVersionDetail(versionId, fetch)
				: Promise.resolve(null)
		]);

	const portalConfigResult =
		portalResult?.ok === true
			? { portalConfig: portalResult.data, portalConfigLoadError: null }
			: portalResult && !portalResult.ok
				? { portalConfigLoadError: portalResult.error }
				: {};

	return {
		isAdministrator: isAdministratorProfile(locals.user?.profile),
		...portalConfigResult,
		duplicateDetection: duplicateResult?.ok ? duplicateResult.data : null,
		duplicateDetectionLoadError:
			duplicateResult && !duplicateResult.ok ? duplicateResult.error : null,
		slaPolicy: slaResult?.ok ? slaResult.data : null,
		slaPolicyLoadError: slaResult && !slaResult.ok ? slaResult.error : null,
		slaPolicyVersions: slaHistoryResult?.ok ? slaHistoryResult.data.items : [],
		slaPolicyHistoryQuery: historyQuery,
		slaPolicyHistoryPage: slaHistoryResult?.ok
			? {
					page: slaHistoryResult.data.page,
					pageSize: slaHistoryResult.data.pageSize,
					total: slaHistoryResult.data.total,
					totalPages: slaHistoryResult.data.totalPages
				}
			: null,
		slaPolicyHistoryLoadError:
			slaHistoryResult && !slaHistoryResult.ok ? slaHistoryResult.error : null,
		slaPolicyVersionDetail: slaDetailResult?.ok ? slaDetailResult.data : null,
		slaPolicyVersionDetailError:
			requestedVersionId && !versionId
				? { message: 'Identificador de versão inválido.' }
				: slaDetailResult && !slaDetailResult.ok
					? slaDetailResult.error
					: null
	};
};
