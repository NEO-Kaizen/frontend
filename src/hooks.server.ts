import type { Handle, HandleFetch } from '@sveltejs/kit';
import { env as privateEnv } from '$env/dynamic/private';
import { env } from '$env/dynamic/public';
import { getMe } from '$lib/services/auth.service';
import { loadPortalConfig } from '$lib/config/portal-config.service';

const SESSION_COOKIE_NAME = 'session_id';

export const handle: Handle = async ({ event, resolve }) => {
	const sessionId = event.cookies.get(SESSION_COOKIE_NAME);

	if (sessionId) {
		const result = await getMe(event.fetch, sessionId);
		event.locals.user = result.ok ? result.data : null;
	} else {
		event.locals.user = null;
	}

	event.locals.portalConfig = await loadPortalConfig(event.fetch);
	return resolve(event);
};

// O fetch do load encaminha cookie apenas para o mesmo host ou subdomínio do app.
// Em topologias de domínios irmãos, completamos a lacuna.
//
// Quando a API pública usa a mesma origem do app, uma chamada com o `fetch` do evento
// é atendida internamente pelo SvelteKit e reentra no `handle` — o que vira recursão
// (heap esgotado na primeira requisição). Por isso ela é reescrita para a URL interna,
// que sempre sai para a rede. Sem a URL interna, falhamos explicitamente em vez de
// entrar em loop.
export const handleFetch: HandleFetch = ({ event, request, fetch }) => {
	const publicApiUrl = env.PUBLIC_API_URL ? new URL(env.PUBLIC_API_URL) : null;
	const internalApiUrl = privateEnv.API_INTERNAL_URL ? new URL(privateEnv.API_INTERNAL_URL) : null;
	const target = new URL(request.url);

	if (!publicApiUrl) return fetch(request);

	const publicApiPath = publicApiUrl.pathname.replace(/\/$/, '');
	const isPublicApiRequest =
		target.origin === publicApiUrl.origin &&
		(target.pathname === publicApiPath || target.pathname.startsWith(`${publicApiPath}/`));

	if (isPublicApiRequest && internalApiUrl) {
		const suffix = target.pathname.slice(publicApiPath.length);
		const internalPath = internalApiUrl.pathname.replace(/\/$/, '');
		const internalTarget = new URL(internalApiUrl);

		internalTarget.pathname = `${internalPath}${suffix}`;
		internalTarget.search = target.search;
		request = new Request(internalTarget, request);

		const cookie = event.request.headers.get('cookie');

		if (cookie && !request.headers.has('cookie')) {
			request.headers.set('cookie', cookie);
		}

		return fetch(request);
	}

	if (isPublicApiRequest && target.origin === event.url.origin) {
		throw new Error(
			'API_INTERNAL_URL precisa estar definida quando a API pública usa a mesma origem do app.'
		);
	}

	if (target.origin === publicApiUrl.origin) {
		const appHost = event.url.hostname;
		const apiHost = target.hostname;
		const kitForwards = apiHost === appHost || apiHost.endsWith(`.${appHost}`);

		if (!kitForwards) {
			const cookie = event.request.headers.get('cookie');
			if (cookie) request.headers.set('cookie', cookie);
		}
	}

	return fetch(request);
};
