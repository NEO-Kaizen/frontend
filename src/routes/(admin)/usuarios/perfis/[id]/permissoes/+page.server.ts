import { redirect } from '@sveltejs/kit';
import { guardAny, has } from '$lib/services/access.service';
import { getProfile, getProfileKeyCatalog } from '$lib/services/profile.service';
import type { Profile, ProfileKeyCatalog } from '$lib/types/profile';
import type { Result } from '$lib/types/result';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, locals, params }) => {
	guardAny(['profile:manage', 'profile:read'], locals.user, '/usuarios');

	const profileId = params.id;
	const canManage = has('profile:manage', locals.user);

	const [profileResult, catalogResult] = await Promise.all([
		getProfile(profileId, fetch),
		getProfileKeyCatalog(fetch)
	]);

	return {
		user: locals.user,
		canManage,
		profileId,
		profileResult,
		catalogResult
	};
};
