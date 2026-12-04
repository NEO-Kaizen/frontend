import { resolve } from '$app/paths';
import { redirect } from '@sveltejs/kit';

import { guardAny, has } from '$lib/services/access.service';
import { getProfileKeyCatalog, listProfiles } from '$lib/services/profile.service';
import { canEditProfile } from '$lib/utils/permission-checks';
import type { PageServerLoad } from './$types';

const USUARIOS_PATH = resolve('/(admin)/usuarios');

export const load: PageServerLoad = async ({ fetch, locals, params, url }) => {
	guardAny(['profile:read'], locals.user, url.pathname);

	const canManage = has('profile:manage', locals.user);
	const profileId = params.profileId;
	const isCreate = profileId === 'novo';

	// Sem `profile:manage`, a rota só serve leitura; "/novo" não tem perfil
	// para ser exibido e não deve renderizar uma página vazia.
	if (isCreate && !canManage) {
		redirect(303, `${USUARIOS_PATH}?tab=perfis`);
	}

	let profile = null;
	let sourceProfile = null;

	if (!isCreate) {
		if (!/^[1-9]\d*$/.test(profileId)) {
			redirect(303, `${USUARIOS_PATH}?tab=perfis`);
		}
		const profilesResult = await listProfiles(fetch);
		profile = profilesResult.ok
			? (profilesResult.data.find((item) => item.id === profileId) ?? null)
			: null;
		if (!profile) {
			redirect(303, `${USUARIOS_PATH}?tab=perfis`);
		}
	} else {
		const duplicateId = url.searchParams.get('duplicate');
		if (duplicateId && /^[1-9]\d*$/.test(duplicateId)) {
			const profilesResult = await listProfiles(fetch);
			sourceProfile = profilesResult.ok
				? (profilesResult.data.find((item) => item.id === duplicateId) ?? null)
				: null;
		}
	}

	const catalogResult = await getProfileKeyCatalog(fetch);

	// `profile:manage` não implica dominância sobre todos os perfis: sem alçada
	// sobre a linha, a rota é somente-leitura (inclusive por deep link).
	let mode: 'create' | 'edit' | 'duplicate' | 'view' = 'view';
	if (canManage) {
		if (isCreate) {
			mode = sourceProfile ? 'duplicate' : 'create';
		} else if (
			url.searchParams.get('mode') === 'view' ||
			!canEditProfile(locals.user, profile as NonNullable<typeof profile>)
		) {
			mode = 'view';
		} else {
			mode = 'edit';
		}
	}

	return {
		user: locals.user,
		profile,
		sourceProfile,
		catalog: catalogResult.ok ? catalogResult.data : null,
		catalogError: catalogResult.ok ? '' : catalogResult.error.message,
		mode,
		saved: url.searchParams.get('saved') === '1'
	};
};
