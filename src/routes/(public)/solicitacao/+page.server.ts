import { loadRequestDraft } from '$lib/services/request-draft.service';
import { getMyProfile } from '$lib/services/user.service';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, fetch }) => {
	// A tela de solicitação é aberta a visitantes; a sessão é opcional. O
	// rascunho retomável (RF19) só é buscado quando há usuário autenticado.
	const [profile, draftResult] = await Promise.all([
		locals.user ? getMyProfile(fetch) : Promise.resolve(null),
		locals.user ? loadRequestDraft(fetch) : Promise.resolve(null)
	]);

	return {
		requesterProfile: profile?.ok ? profile.data.requester : null,
		serverDraft: draftResult?.ok ? draftResult.data.draft : null
	};
};
