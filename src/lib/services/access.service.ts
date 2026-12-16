import { redirect } from '@sveltejs/kit';
import type { RouteId } from '$app/types';
import type { SessionUser } from '$lib/types/auth';
import type { UserType } from '$lib/types/user';

const LOGIN_PATH = '/login' as const;
const UNAUTHORIZED_PATH = '/sem-autorizacao' as const;
const CHANGE_PASSWORD_PATH = '/redefinir-senha' as const;
const HOME_PATH = '/' as const;
const DASHBOARD_ROUTE = '/(admin)/home' as const;
const DASHBOARD_PATH = '/home' as const;

type PostLoginRoute = typeof CHANGE_PASSWORD_PATH | typeof DASHBOARD_PATH | typeof HOME_PATH;

export type GuardRuleId = 'anySession' | 'internalArea' | 'managementOnly' | 'adminOnly';

const INTERNAL_PROFILES: readonly UserType[] = ['Analista', 'Gestor', 'Administrador'];

const GUARD_RULES: Record<GuardRuleId, { profiles: 'any' | readonly UserType[] }> = {
	anySession: { profiles: 'any' },
	internalArea: { profiles: INTERNAL_PROFILES },
	managementOnly: { profiles: ['Gestor', 'Administrador'] },
	adminOnly: { profiles: ['Administrador'] }
};

export function isInternalProfile(role: UserType): boolean {
	return INTERNAL_PROFILES.includes(role);
}

// Permissão de edição do conteúdo interno da solicitação (informações e
// mapeamento): Administrador edita qualquer uma; os demais perfis editam
// apenas a solicitação que lhes foi atribuída (responsável). O Gestor
// visualiza em somente leitura porque não é atribuído como responsável.
// A regra vive aqui para nenhum componente precisar de role hardcoded.
export function canEditSolicitation(
	assigneeId: string | null | undefined,
	user: SessionUser | null
): boolean {
	if (!user) return false;
	if (user.role === 'Administrador') return true;
	return Boolean(assigneeId && assigneeId === user.id);
}

// Visualização da triagem (`GET /triage`): Administrador e Gestor sempre
// visualizam (o Gestor em somente leitura); o Analista apenas quando é o
// responsável atual (`assignee`) da solicitação. A edição/finalização
// permanece restrita a `canEditSolicitation` (Administrador ou responsável).
export function canViewTriage(
	assigneeId: string | null | undefined,
	user: SessionUser | null
): boolean {
	if (!user) return false;
	if (user.role === 'Administrador' || user.role === 'Gestor') return true;
	return Boolean(assigneeId && assigneeId === user.id);
}

export function isProfileAllowed(role: UserType, profiles: 'any' | readonly UserType[]): boolean {
	return profiles === 'any' || profiles.includes(role);
}

export function canAssignAnalyst(user: SessionUser | null): boolean {
	return user?.role === 'Administrador';
}

export function canCalculatePriority(user: SessionUser | null, assigneeId: string | null): boolean {
	if (!user) return false;
	if (user.role === 'Administrador') return true;
	if (user.role === 'Analista' && assigneeId !== null && user.id === assigneeId) return true;
	return false;
}

// Quem pode abrir "Alterar Status" (`PATCH /requests/:protocol/status`, §3.3):
// Administrador (bypass — qualquer `isActive`) ou o Analista com custódia da
// solicitação (responsável de triagem ou de mapeamento). Gestor e demais
// perfis são somente leitura. O status atual ser terminal não bloqueia por si
// — o backend não aplica esse gate no `PATCH /status`; a elegibilidade do alvo
// (free/ativo/não restrito) já é filtrada em `statusChangeTargets`. A lista de
// alvos válidos é derivada do PortalConfig.
export function canChangeStatusRole(
	user: SessionUser | null,
	assigneeId: string | null | undefined,
	mappingAssigneeId: string | null | undefined
): 'admin' | 'analyst' | null {
	if (!user) return null;
	if (user.role === 'Administrador') return 'admin';
	if (user.role !== 'Analista') return null;
	const hasCustody =
		Boolean(assigneeId && assigneeId === user.id) ||
		Boolean(mappingAssigneeId && mappingAssigneeId === user.id);
	return hasCustody ? 'analyst' : null;
}

export function isAllowedReturnTo(value: string): value is PostLoginRoute {
	if (!value.startsWith('/')) return false;
	if (value.includes('://')) return false;
	if (value.startsWith('//')) return false;
	return true;
}

export function canReadQueue(user: SessionUser | null): boolean {
	if (!user || user.role === 'Solicitante') return false;
	if (user.permissions === undefined) return isInternalProfile(user.role);
	return (
		Array.isArray(user.permissions) &&
		user.permissions.some(
			(grant) =>
				grant?.key === 'queue:read' && (grant.custody === 'assigned' || grant.custody === 'all')
		)
	);
}

// Monitoramento de SLA da RF01: exclusivo de Analista e Visualizador com
// `queue:read` custodial. Administrador conserva a fila comum, mas não recebe
// sinais, indicadores, filtros nem o WebSocket da RF01.
// `Visualizador` existe no backend mas ainda não no union UserType deste
// repositório; a checagem local evita ampliar o tipo fora do escopo.
type SlaMonitoringProfile = 'Analista' | 'Visualizador';
const SLA_MONITORING_PROFILES: readonly SlaMonitoringProfile[] = ['Analista', 'Visualizador'];

function isSlaMonitoringProfile(role: string): role is SlaMonitoringProfile {
	return (SLA_MONITORING_PROFILES as readonly string[]).includes(role);
}

export function canMonitorSlaQueue(user: SessionUser | null): boolean {
	if (!user || !isSlaMonitoringProfile(user.role)) return false;
	if (!Array.isArray(user.permissions)) return false;

	return user.permissions.some(
		(grant) =>
			grant?.key === 'queue:read' && (grant.custody === 'assigned' || grant.custody === 'all')
	);
}

export function guard(rule: GuardRuleId, user: SessionUser | null, pathname?: string): void {
	const profiles = GUARD_RULES[rule].profiles;
	if (!user) {
		const returnUrl =
			pathname && isAllowedReturnTo(pathname)
				? `${LOGIN_PATH}?returnTo=${encodeURIComponent(pathname)}`
				: LOGIN_PATH;
		redirect(303, returnUrl);
	}
	const queueList = rule === 'internalArea' && (pathname === '/fila' || pathname === '/fila/');
	if (queueList ? !canReadQueue(user) : !isProfileAllowed(user.role, profiles)) {
		redirect(303, UNAUTHORIZED_PATH);
	}
}

export function redirectToLogin(url: URL, loginUrl: string): never {
	const returnTo = url.pathname + url.search;
	const searchParams = new URLSearchParams({ returnTo });
	redirect(303, `${loginUrl}?${searchParams.toString()}`);
}

export function getHomeRedirect(
	user: SessionUser | null
): Extract<RouteId, '/(admin)/home'> | null {
	if (user && isInternalProfile(user.role)) {
		return DASHBOARD_ROUTE;
	}
	return null;
}

export function isPasswordChangeRequired(user: SessionUser | null): boolean {
	return Boolean(user?.mustChangePassword);
}

export function isPasswordChangeRoute(pathname: string): boolean {
	return pathname.startsWith(CHANGE_PASSWORD_PATH);
}

export function guardPasswordChange(user: SessionUser | null, pathname: string): void {
	if (user && isPasswordChangeRequired(user) && !isPasswordChangeRoute(pathname)) {
		redirect(303, CHANGE_PASSWORD_PATH);
	}
}

export function getPostLoginRedirect(user: SessionUser, returnTo?: string | null): string {
	if (isPasswordChangeRequired(user)) {
		if (returnTo && isAllowedReturnTo(returnTo)) {
			return `${CHANGE_PASSWORD_PATH}?returnTo=${encodeURIComponent(returnTo)}`;
		}
		return CHANGE_PASSWORD_PATH;
	}

	if (returnTo && isAllowedReturnTo(returnTo)) {
		return returnTo;
	}

	if (INTERNAL_PROFILES.includes(user.role)) {
		return DASHBOARD_PATH;
	}

	return HOME_PATH;
}
