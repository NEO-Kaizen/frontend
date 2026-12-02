import { redirect } from '@sveltejs/kit';
import { guard, has } from '$lib/services/access.service';
import { getProfile, getProfileKeyCatalog } from '$lib/services/profile.service';
import { canEditProfile } from '$lib/utils/permission-checks';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, locals, params, url }) => {
	guard('profile:read', locals.user, url.pathname);

	const profileId = params.id;
	if (!/^[1-9]\d*$/.test(profileId)) {
		redirect(303, '/usuarios?tab=perfis');
	}

	const [profileResult, catalogResult] = await Promise.all([
		getProfile(profileId, fetch),
		getProfileKeyCatalog(fetch)
	]);

	if (!profileResult.ok) {
		redirect(303, '/usuarios?tab=perfis');
	}

	const profile = profileResult.data;
	const canManage = has('profile:manage', locals.user);
	const canEdit = canManage && canEditProfile(locals.user, profile);

	return {
		user: locals.user,
		profile,
		catalog: catalogResult.ok ? catalogResult.data : null,
		canManage,
		canEdit,
		profileResult,
		catalogResult
	};
};
