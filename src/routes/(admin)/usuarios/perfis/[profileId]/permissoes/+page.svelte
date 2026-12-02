<script lang="ts">
	import { goto, refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { untrack } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import ProfileIdentityFields from '../../../components/ProfileIdentityFields.svelte';
	import type { SessionUser } from '$lib/types/auth';
	import type { Permission, PermissionCustody, PermissionKey } from '$lib/types/permission';
	import { SELF_SERVICE_KEYS } from '$lib/types/permission';
	import type { Profile, ProfileKeyCatalog } from '$lib/types/profile';
	import { createProfile, duplicateProfile, updateProfile } from '$lib/services/profile.service';
	import { permissionLabel } from '$lib/services/profiles/permission-ui';
	import { custodyLabels, profileDisplayName } from '$lib/utils/profile-labels';
	import {
		SELF_SERVICE_CONSEQUENCES,
		actorCanGrant,
		buildPermissions,
		createProfilePayload,
		duplicateProfileName,
		expandWithDependencies,
		dependentsOf,
		findMissingDependencies,
		flagRequirementsMet,
		grantableCustodies,
		groupCatalogResources,
		isSelfServiceKey,
		sameComposition,
		ungrantableDependencies,
		updateProfilePayload,
		validateProfileForm,
		type SelfServiceKey
	} from '$lib/services/profiles/profile-editor.rules';
	import ProfileAssignmentFlags from '../../../components/ProfileAssignmentFlags.svelte';
	import ProfileCompositionSection from '../../../components/ProfileCompositionSection.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const profile = $derived(data.profile);
	const sourceProfile = $derived(data.sourceProfile);
	const catalog = $derived(data.catalog as ProfileKeyCatalog | null);
	const user = $derived(data.user as SessionUser | null);
	const mode = $derived(data.mode);
	const canEdit = $derived(
		data.canManage && (mode === 'create' || mode === 'duplicate' || mode === 'edit')
	);

	const isCreate = $derived(mode === 'create' || mode === 'duplicate');

	const initialProfile = $derived(mode === 'duplicate' ? sourceProfile : profile);
	const initialName = $derived(initialProfile ? profileDisplayName(initialProfile) : '');

	let name = $state(
		untrack(() =>
			mode === 'duplicate' && initialProfile ? duplicateProfileName(initialName) : initialName
		)
	);
	let description = $state(untrack(() => initialProfile?.description ?? ''));

	let selectedKeys = $state<PermissionKey[]>(
		untrack(() => initialProfile?.permissions.map((p) => p.key) ?? [])
	);
	let selectedCustodies = $state<Partial<Record<PermissionKey, PermissionCustody>>>(
		untrack(() =>
			Object.fromEntries(initialProfile?.permissions.map((p) => [p.key, p.custody]) ?? [])
		)
	);
	let isAssignableTriage = $state(untrack(() => initialProfile?.isAssignableTriage ?? false));
	let isAssignableMapping = $state(untrack(() => initialProfile?.isAssignableMapping ?? false));
	let removedSelfServiceConfirmed = $state<SelfServiceKey[]>([]);
	let dependencyFeedback = $state('');
	let saveError = $state('');
	let nameError = $state('');
	let isSaving = $state(false);
	let confirmOpen = $state(false);

	const resources = $derived(catalog ? groupCatalogResources(catalog) : []);
	const catalogKeys = $derived(resources.flatMap((r) => r.keys));
	const compositionLimit = $derived(catalog ? catalog.permissions.length : 0);

	const canEditComposition = $derived(
		mode === 'create' ||
			mode === 'duplicate' ||
			(data.profile !== null &&
				data.profile.permissions.every((permission) =>
					actorCanGrant(
						user as SessionUser,
						permission.key,
						permission.custody,
						catalog as ProfileKeyCatalog
					)
				))
	);

	const lockedByFlags = $derived([
		...(isAssignableTriage ? (catalog?.assignabilityPredicates.triage ?? []) : []),
		...(isAssignableMapping ? (catalog?.assignabilityPredicates.mapping ?? []) : [])
	]);

	const builtPermissions = $derived(
		catalog
			? buildPermissions({
					selectedKeys,
					selectedCustodies,
					currentPermissions: initialProfile?.permissions ?? [],
					user: user as SessionUser,
					catalog
				})
			: []
	);
	const missingDependencies = $derived(findMissingDependencies(catalogKeys, selectedKeys));
	const hasAssignedCustody = $derived(builtPermissions.some((p) => p.custody === 'assigned'));
	const removedSelfServiceKeys = $derived(
		SELF_SERVICE_KEYS.filter(
			(key) =>
				(initialProfile?.permissions ?? []).some((p) => p.key === key) &&
				!selectedKeys.includes(key)
		)
	);
	const unconfirmedSelfServiceKeys = $derived(
		removedSelfServiceKeys.filter((key) => !removedSelfServiceConfirmed.includes(key))
	);
	const triageRequirementsMet = $derived(
		catalog ? flagRequirementsMet(catalog, selectedKeys, 'isAssignableTriage') : true
	);
	const mappingRequirementsMet = $derived(
		catalog ? flagRequirementsMet(catalog, selectedKeys, 'isAssignableMapping') : true
	);
	const triageMissingLabels = $derived(
		catalog
			? catalog.assignabilityPredicates.triage
					.filter((key) => !selectedKeys.includes(key))
					.map(permissionLabel)
			: []
	);
	const mappingMissingLabels = $derived(
		catalog
			? catalog.assignabilityPredicates.mapping
					.filter((key) => !selectedKeys.includes(key))
					.map(permissionLabel)
			: []
	);
	const compositionChanged = $derived(
		canEditComposition && !sameComposition(initialProfile?.permissions ?? [], builtPermissions)
	);
	const flagsChanged = $derived(
		isAssignableTriage !== (initialProfile?.isAssignableTriage ?? false) ||
			isAssignableMapping !== (initialProfile?.isAssignableMapping ?? false)
	);
	const identityChanged = $derived(
		name.trim() !== (initialProfile ? profileDisplayName(initialProfile) : '') ||
			description.trim() !== (initialProfile?.description ?? '')
	);
	const hasPendingChanges = $derived(identityChanged || compositionChanged || flagsChanged);

	const addedPermissions = $derived(
		builtPermissions.filter(
			(p) => !(initialProfile?.permissions ?? []).some((c) => c.key === p.key)
		)
	);
	const removedPermissions = $derived(
		(initialProfile?.permissions ?? []).filter((p) => !selectedKeys.includes(p.key))
	);
	const custodyChanges = $derived.by(() => {
		const prev = new Map((initialProfile?.permissions ?? []).map((p) => [p.key, p.custody]));
		return builtPermissions.flatMap((p) => {
			const previous = prev.get(p.key);
			return previous && previous !== p.custody
				? [`${permissionLabel(p.key)}: ${custodyLabels[previous]} → ${custodyLabels[p.custody]}`]
				: [];
		});
	});

	function formatPermissionWithCustody(permission: Permission): string {
		return `${permissionLabel(permission.key)} (${custodyLabels[permission.custody]})`;
	}

	function setAssignmentFlag(
		flag: 'isAssignableTriage' | 'isAssignableMapping',
		checked: boolean
	): boolean {
		if (isSaving) return false;
		if (!checked) {
			if (flag === 'isAssignableTriage') isAssignableTriage = false;
			else isAssignableMapping = false;
			saveError = '';
			return true;
		}
		const predicate =
			flag === 'isAssignableTriage'
				? (catalog?.assignabilityPredicates.triage ?? [])
				: (catalog?.assignabilityPredicates.mapping ?? []);
		const requiredKeys = expandWithDependencies([...selectedKeys, ...predicate], catalogKeys);
		const newKeys = requiredKeys.filter((key) => !selectedKeys.includes(key));
		const blockedKeys = newKeys.filter(
			(key) =>
				grantableCustodies(user as SessionUser, key, catalog as ProfileKeyCatalog).length === 0
		);
		if (blockedKeys.length > 0) {
			saveError = `Não é possível marcar esta flag: sua conta não pode conceder ${blockedKeys
				.map(permissionLabel)
				.join(', ')}.`;
			return false;
		}
		if (!canEditComposition && newKeys.length > 0) {
			saveError = `A composição deste perfil está bloqueada para sua conta, então não é possível incluir as permissões exigidas: ${newKeys
				.map(permissionLabel)
				.join(', ')}.`;
			return false;
		}
		if (newKeys.length > 0) {
			selectedKeys = requiredKeys;
			removedSelfServiceConfirmed = removedSelfServiceConfirmed.filter(
				(key) => !newKeys.includes(key)
			);
		}
		if (flag === 'isAssignableTriage') isAssignableTriage = true;
		else isAssignableMapping = true;
		saveError = '';
		return true;
	}

	function setKeySelected(key: PermissionKey, checked: boolean): void {
		if (!checked) {
			const dependents = dependentsOf(key, selectedKeys, catalogKeys);
			if (dependents.length > 0) {
				dependencyFeedback = `Remova primeiro as permissões que exigem ${permissionLabel(key)}: ${dependents
					.map(permissionLabel)
					.join(', ')}.`;
				return;
			}
			if (lockedByFlags.includes(key)) {
				dependencyFeedback = 'Exigida pela flag de atribuição do perfil.';
				return;
			}
			dependencyFeedback = '';
			selectedKeys = selectedKeys.filter((item) => item !== key);
			removedSelfServiceConfirmed = removedSelfServiceConfirmed.filter((item) => item !== key);
			return;
		}
		const blockedDependencies = ungrantableDependencies(
			user as SessionUser,
			key,
			catalog as ProfileKeyCatalog
		);
		if (blockedDependencies.length > 0) {
			dependencyFeedback = `Não é possível incluir ${permissionLabel(key)}: sua conta não pode conceder ${blockedDependencies
				.map(permissionLabel)
				.join(', ')}.`;
			return;
		}
		const nextKeys = expandWithDependencies([...selectedKeys, key], catalogKeys);
		const included = nextKeys.filter(
			(candidate) => candidate !== key && !selectedKeys.includes(candidate)
		);
		selectedKeys = nextKeys;
		removedSelfServiceConfirmed = removedSelfServiceConfirmed.filter((item) => item !== key);
		if (included.length > 0) {
			dependencyFeedback = `Incluímos automaticamente: ${included.map(permissionLabel).join(', ')}.`;
		} else {
			dependencyFeedback = '';
		}
	}

	function validate(): boolean {
		const { nameError: nextNameError, saveError: nextSaveError } = validateProfileForm({
			mode: mode === 'duplicate' ? 'duplicate' : mode === 'create' ? 'create' : 'edit',
			name,
			description,
			canEditComposition,
			missingDependencies,
			isAssignableTriage,
			isAssignableMapping,
			hasAssignedCustody,
			triageRequirementsMet,
			mappingRequirementsMet,
			unconfirmedSelfServiceKeys
		});
		nameError = nextNameError;
		saveError = nextSaveError;
		return !nameError && !saveError;
	}

	function requestSave(): void {
		if (isSaving || !validate()) return;
		if (
			mode !== 'create' &&
			mode !== 'duplicate' &&
			(compositionChanged || flagsChanged || identityChanged)
		) {
			confirmOpen = true;
			return;
		}
		void handleSave();
	}

	async function handleSave() {
		if (isSaving || !validate()) return;
		isSaving = true;
		saveError = '';
		if (mode === 'create' || mode === 'duplicate') {
			if (mode === 'duplicate' && sourceProfile) {
				const result = await duplicateProfile(sourceProfile.id, {
					name: name.trim(),
					description: description.trim() || null
				});
				isSaving = false;
				if (!result.ok) {
					saveError = result.error.message;
					return;
				}
				goto(resolve('/(admin)/usuarios'));
				return;
			}
			const result = await createProfile(
				createProfilePayload({
					name,
					description,
					permissions: builtPermissions,
					isAssignableTriage,
					isAssignableMapping
				})
			);
			isSaving = false;
			if (!result.ok) {
				saveError = result.error.message;
				return;
			}
			goto(resolve('/(admin)/usuarios'));
			return;
		}
		// edit
		const result = await updateProfile(
			data.profile!.id,
			updateProfilePayload({
				profile: data.profile!,
				name,
				description,
				permissions: builtPermissions,
				compositionChanged,
				canEditComposition,
				isAssignableTriage,
				isAssignableMapping
			})
		);
		isSaving = false;
		if (!result.ok) {
			saveError = result.error.message;
			return;
		}
		confirmOpen = false;
		goto(
			resolve('/(admin)/usuarios/perfis/[profileId]/permissoes?saved=1', {
				profileId: data.profile!.id
			})
		);
	}

	const title = $derived(
		mode === 'create'
			? 'Criar perfil'
			: mode === 'duplicate'
				? 'Duplicar perfil'
				: mode === 'edit'
					? 'Editar perfil'
					: 'Permissões do perfil'
	);
</script>

<main class="content-container permissions-page">
	<header class="page-header">
		<a class="back-link" href={resolve('/(admin)/usuarios')}>
			<Icon iconName="arrowBack" iconSize="sm" />
			<span>Voltar para perfis</span>
		</a>

		<div class="title-row">
			<div class="title-block">
				<h1>{title}</h1>
				{#if (mode === 'edit' || mode === 'view') && profile}
					<p class="page-subtitle">Perfil: {profileDisplayName(profile)}</p>
				{/if}
				<span class={['mode-badge', { edit: mode === 'edit' || mode === 'create' }]}>
					{mode === 'view' ? 'Visualização' : 'Edição'}
				</span>
			</div>
		</div>
	</header>

	{#if data.saved}
		<p class="success-banner" role="status">Permissões atualizadas com sucesso.</p>
	{/if}

	{#if data.catalogError || !catalog || !user}
		<div class="state error" role="alert">
			<p>{data.catalogError || 'Catálogo de permissões indisponível.'}</p>
			<Button variant="outline" onclick={() => refreshAll()}>Tentar novamente</Button>
		</div>
	{:else}
		{#if mode === 'create' || mode === 'duplicate'}
			<ProfileIdentityFields bind:name bind:description {nameError} disabled={isSaving} />
		{:else}
			{#if profile}
				<section class="profile-summary" aria-label="Resumo do perfil">
					<div class="summary-row">
						<span class="summary-label">Perfil</span>
						<strong>{profileDisplayName(profile)}</strong>
						<span class={['status-pill', { active: profile.isActive }]}>
							{profile.isActive ? 'Ativo' : 'Inativo'}
						</span>
					</div>
					{#if profile.description}
						<div class="summary-row">
							<span class="summary-label">Descrição</span>
							<span>{profile.description}</span>
						</div>
					{/if}
				</section>
			{/if}
		{/if}

		<ProfileCompositionSection
			{resources}
			{catalog}
			{user}
			canEditComposition={mode === 'view' ? false : canEditComposition}
			isCompositionLocked={mode === 'edit' && !canEditComposition}
			{compositionLimit}
			{isSaving}
			{missingDependencies}
			{removedSelfServiceKeys}
			lockedKeys={lockedByFlags}
			bind:selectedKeys
			bind:selectedCustodies
			bind:removedSelfServiceConfirmed
		/>

		{#if mode !== 'view'}
			<ProfileAssignmentFlags
				{isAssignableTriage}
				{isAssignableMapping}
				{triageMissingLabels}
				{mappingMissingLabels}
				{isSaving}
				onflagchange={setAssignmentFlag}
			/>
		{/if}

		{#if dependencyFeedback}
			<p class="dependency-guidance" role="status" aria-live="polite">{dependencyFeedback}</p>
		{/if}

		{#if missingDependencies.length > 0}
			<div class="dependency-error" role="alert">
				<strong>Dependências faltantes</strong>
				<ul>
					{#each missingDependencies as missing, index (`${missing.key}-${missing.dependency}-${index}`)}
						<li>{missing.key} exige {missing.dependency}.</li>
					{/each}
				</ul>
			</div>
		{/if}

		{#if removedSelfServiceKeys.length > 0}
			<div class="self-service-confirmations">
				<strong>Confirme as consequências de remover permissões de autoatendimento</strong>
				{#each removedSelfServiceKeys as key (key)}
					<label>
						<input
							type="checkbox"
							checked={removedSelfServiceConfirmed.includes(key)}
							disabled={isSaving}
							onchange={(event) => {
								removedSelfServiceConfirmed = event.currentTarget.checked
									? [...removedSelfServiceConfirmed, key]
									: removedSelfServiceConfirmed.filter((item) => item !== key);
							}}
						/>
						<span>Confirmo que ao remover <code>{key}</code>, {SELF_SERVICE_CONSEQUENCES[key]}</span
						>
					</label>
				{/each}
			</div>
		{/if}

		{#if saveError}
			<p class="form-error" role="alert">{saveError}</p>
		{/if}

		{#if nameError}
			<p class="form-error" role="alert">{nameError}</p>
		{/if}

		{#if mode !== 'view'}
			<div class="modal-actions">
				<Button
					variant="outline-neutral"
					disabled={isSaving}
					onclick={() => goto(resolve('/(admin)/usuarios'))}
				>
					Cancelar
				</Button>
				<Button
					type="button"
					variant="primary"
					loading={isSaving}
					disabled={mode === 'edit' && !hasPendingChanges}
					onclick={requestSave}
				>
					{mode === 'create'
						? 'Criar perfil'
						: mode === 'duplicate'
							? 'Duplicar perfil'
							: 'Salvar alterações'}
				</Button>
			</div>
		{/if}
	{/if}
</main>

<ConfirmDialog
	open={confirmOpen}
	title="Confirmar alterações do perfil"
	description="Revise o que será alterado antes de salvar."
	confirmLabel="Salvar alterações"
	onConfirm={() => {
		confirmOpen = false;
		void handleSave();
	}}
	onClose={() => (confirmOpen = false)}
>
	{#snippet details()}
		<ul class="change-list">
			{#if identityChanged}
				<li>
					<strong>Identificação</strong>
					<ul>
						{#if name.trim() !== (initialProfile ? profileDisplayName(initialProfile) : '')}
							<li>
								Nome: “{initialProfile ? profileDisplayName(initialProfile) : ''}” → “{name.trim()}”
							</li>
						{/if}
						{#if description.trim() !== (initialProfile?.description ?? '')}
							<li>Descrição alterada</li>
						{/if}
					</ul>
				</li>
			{/if}
			{#if compositionChanged}
				<li>
					<strong>Composição</strong>
					<ul>
						<li>{builtPermissions.length} permissões selecionadas</li>
						{#if addedPermissions.length > 0}
							<li>Incluídas: {addedPermissions.map(formatPermissionWithCustody).join(', ')}</li>
						{/if}
						{#if removedPermissions.length > 0}
							<li>Removidas: {removedPermissions.map(formatPermissionWithCustody).join(', ')}</li>
						{/if}
						{#if custodyChanges.length > 0}
							<li>Escopo alterado: {custodyChanges.join('; ')}</li>
						{/if}
					</ul>
				</li>
			{/if}
			{#if flagsChanged}
				<li>
					<strong>Atribuição</strong>
					<ul>
						<li>Triagem: {isAssignableTriage ? 'ligada' : 'desligada'}</li>
						<li>Mapeamento: {isAssignableMapping ? 'ligada' : 'desligada'}</li>
					</ul>
				</li>
			{/if}
		</ul>
	{/snippet}
</ConfirmDialog>

<style>
	.permissions-page {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-lg);
	}

	.page-header {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
	}

	.back-link {
		display: inline-flex;
		align-items: center;
		gap: var(--spacing-xs);
		color: var(--secondary-color);
		font: var(--label);
		text-decoration: none;
		width: fit-content;
	}

	.back-link:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
		border-radius: var(--radius-sm);
	}

	.title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--spacing-md);
	}

	.title-block {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
	}

	.page-header h1 {
		margin: 0;
		font: var(--h1);
		color: var(--heading-color);
	}

	.page-subtitle {
		margin: 0;
		font: var(--paragrafo);
		color: var(--black);
	}

	.mode-badge {
		display: inline-block;
		width: fit-content;
		padding: 2px 8px;
		border-radius: 999px;
		background: var(--tint);
		color: var(--primary-color);
		font: var(--label);
		font-size: 11px;
	}

	.mode-badge.edit {
		background: var(--status-yellow-bg);
		color: var(--heading-color);
	}

	.success-banner {
		margin: 0;
		padding: var(--spacing-sm) var(--spacing-md);
		background-color: var(--status-green-bg);
		color: var(--status-green);
		border-radius: var(--radius-sm);
		font: var(--label);
	}

	.profile-summary {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
		padding: var(--spacing-md);
		background-color: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-md);
		box-shadow: var(--regular-shadow);
	}

	.summary-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--spacing-sm);
		font: var(--paragrafo);
		color: var(--black);
	}

	.summary-label {
		color: var(--gray);
		font: var(--label);
		min-width: 100px;
	}

	.status-pill {
		padding: 1px 8px;
		border-radius: 999px;
		background: var(--background-color);
		color: var(--gray);
		font: var(--label);
		font-size: 11px;
	}

	.status-pill.active {
		background: var(--status-green-bg);
		color: var(--status-green);
	}

	.state {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--spacing-md);
		min-height: 180px;
		margin: 0;
		padding: var(--spacing-xl);
		color: var(--gray);
		text-align: center;
		border: var(--border-default);
		border-radius: var(--radius-md);
		background-color: var(--white);
	}

	.state.error {
		color: var(--status-red);
	}

	.dependency-guidance {
		margin: 0;
		padding: var(--spacing-sm) var(--spacing-md);
		border-radius: var(--radius-sm);
		background: var(--background-color);
		color: var(--gray);
		border: 1px solid var(--status-orange);
		color: var(--heading-color);
	}

	.dependency-guidance:empty {
		display: none;
	}

	.dependency-error {
		padding: var(--spacing-sm) var(--spacing-md);
		border-radius: var(--radius-sm);
		background: var(--status-error-bg);
		color: var(--status-red);
	}

	.dependency-error ul {
		margin: var(--spacing-xs) 0 0;
		padding-left: 20px;
	}

	.self-service-confirmations {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		padding: var(--spacing-sm);
		border: 1px solid var(--status-orange);
		border-radius: var(--radius-sm);
	}

	.self-service-confirmations strong {
		color: var(--heading-color);
		font: var(--label);
	}

	.self-service-confirmations label {
		display: flex;
		align-items: flex-start;
		gap: var(--spacing-sm);
		color: var(--black);
		font: var(--paragrafo);
	}

	.form-error {
		margin: 0;
		padding: var(--spacing-sm) var(--spacing-md);
		border-radius: var(--radius-sm);
		background: var(--status-error-bg);
		color: var(--status-red);
	}

	.modal-actions {
		display: flex;
		justify-content: flex-end;
		gap: var(--spacing-sm);
		padding-top: var(--spacing-md);
		border-top: var(--border-default);
	}

	.change-list,
	.change-list ul {
		margin: 0;
		padding-left: 18px;
		color: var(--black);
		font: var(--paragrafo);
	}

	.change-list {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
	}

	.change-list strong {
		color: var(--heading-color);
		font: var(--label);
	}

	@media (prefers-reduced-motion: reduce) {
		.back-link {
			transition: none;
		}
	}
</style>
