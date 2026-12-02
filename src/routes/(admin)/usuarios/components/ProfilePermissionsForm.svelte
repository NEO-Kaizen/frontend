<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import Button from '$lib/components/Button.svelte';
	import type { Profile, ProfileKeyCatalog } from '$lib/types/profile';
	import type { SessionUser } from '$lib/types/auth';
	import type { Permission, PermissionKey } from '$lib/types/permission';
	import { SELF_SERVICE_KEYS } from '$lib/types/permission';
	import { updateProfile } from '$lib/services/profile.service';
	import { permissionLabel } from '$lib/services/profiles/permission-ui';
	import { profileDisplayName } from '$lib/utils/profile-labels';
	import { custodyLabels } from '$lib/utils/profile-labels';
	import ProfileCompositionSection from './ProfileCompositionSection.svelte';
	import ProfileAssignmentFlags from './ProfileAssignmentFlags.svelte';
	import {
		buildPermissions,
		expandWithDependencies,
		findMissingDependencies,
		flagRequirementsMet,
		groupCatalogResources,
		permissionSignature,
		updateProfilePayload,
		validateProfileForm,
		type SelfServiceKey
	} from '$lib/services/profiles/profile-editor.rules';

	interface Props {
		profile: Profile;
		catalog: ProfileKeyCatalog;
		user: SessionUser;
		canEdit: boolean;
		onback?: () => void;
	}

	let { profile, catalog, user, canEdit, onback }: Props = $props();

	let name = $state(untrack(() => profileDisplayName(profile)));
	let description = $state(untrack(() => profile.description ?? ''));
	let selectedKeys = $state<PermissionKey[]>(
		untrack(() => profile.permissions.map((permission) => permission.key))
	);
	let selectedCustodies = $state<Partial<Record<PermissionKey, Permission['custody']>>>(
		untrack(() =>
			Object.fromEntries(
				profile.permissions.map((permission) => [permission.key, permission.custody])
			)
		)
	);
	let isAssignableTriage = $state(untrack(() => profile.isAssignableTriage));
	let isAssignableMapping = $state(untrack(() => profile.isAssignableMapping));
	let removedSelfServiceConfirmed = $state<SelfServiceKey[]>([]);
	let isSaving = $state(false);
	let saveError = $state('');

	const resources = $derived(groupCatalogResources(catalog));
	const catalogKeys = $derived(resources.flatMap((resource) => resource.keys));
	const compositionLimit = $derived(catalog.permissions.length);

	const canEditComposition = $derived(canEdit);

	const currentPermissions = $derived(profile.permissions);
	const builtPermissions = $derived(
		buildPermissions({
			selectedKeys,
			selectedCustodies,
			currentPermissions,
			user,
			catalog
		})
	);
	const missingDependencies = $derived(findMissingDependencies(catalogKeys, selectedKeys));
	const hasAssignedCustody = $derived(
		builtPermissions.some((permission) => permission.custody === 'assigned')
	);
	const removedSelfServiceKeys = $derived(
		SELF_SERVICE_KEYS.filter(
			(key) =>
				currentPermissions.some((permission) => permission.key === key) &&
				!selectedKeys.includes(key)
		)
	);
	const triageRequirementsMet = $derived(
		flagRequirementsMet(catalog, selectedKeys, 'isAssignableTriage')
	);
	const mappingRequirementsMet = $derived(
		flagRequirementsMet(catalog, selectedKeys, 'isAssignableMapping')
	);
	const compositionChanged = $derived(
		permissionSignature(currentPermissions) !== permissionSignature(builtPermissions)
	);

	const triageMissingLabels = $derived(
		catalog.assignabilityPredicates.triage
			.filter((key) => !selectedKeys.includes(key))
			.map(permissionLabel)
	);
	const mappingMissingLabels = $derived(
		catalog.assignabilityPredicates.mapping
			.filter((key) => !selectedKeys.includes(key))
			.map(permissionLabel)
	);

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
				? catalog.assignabilityPredicates.triage
				: catalog.assignabilityPredicates.mapping;
		const requiredKeys = expandWithDependencies([...selectedKeys, ...predicate], catalogKeys);
		const newKeys = requiredKeys.filter((key) => !selectedKeys.includes(key));
		const blockedKeys = newKeys.filter((key) => {
			const custodies = catalog.permissions.find((p) => p.key === key)?.allowedCustodies ?? [];
			return custodies.length === 0;
		});
		if (blockedKeys.length > 0) {
			saveError = `Não é possível marcar esta flag: sua conta não pode conceder ${blockedKeys
				.map(permissionLabel)
				.join(', ')}.`;
			return false;
		}
		if (newKeys.length > 0) {
			selectedKeys = requiredKeys;
		}
		if (flag === 'isAssignableTriage') isAssignableTriage = true;
		else isAssignableMapping = true;
		saveError = '';
		return true;
	}

	async function handleSave() {
		if (!canEdit || isSaving) return;
		const { saveError: nextSaveError } = validateProfileForm({
			mode: 'edit',
			name,
			description,
			canEditComposition,
			missingDependencies,
			isAssignableTriage,
			isAssignableMapping,
			hasAssignedCustody,
			triageRequirementsMet,
			mappingRequirementsMet,
			unconfirmedSelfServiceKeys: []
		});
		if (nextSaveError) {
			saveError = nextSaveError;
			return;
		}
		isSaving = true;
		saveError = '';
		const result = await updateProfile(
			profile.id,
			updateProfilePayload({
				profile,
				name,
				description,
				permissions: builtPermissions,
				compositionChanged,
				canEditComposition,
				isAssignableTriage,
				isAssignableMapping,
				scope: 'permissions'
			})
		);
		isSaving = false;
		if (!result.ok) {
			saveError = result.error.message;
			return;
		}
		if (onback) onback();
		else goto('/usuarios?tab=perfis');
	}
</script>

<section class="permissions-form">
	<header>
		<h1>Permissões do perfil: {profileDisplayName(profile)}</h1>
	</header>

	<ProfileCompositionSection
		{resources}
		{catalog}
		{user}
		{canEditComposition}
		isCompositionLocked={false}
		{compositionLimit}
		{isSaving}
		{missingDependencies}
		removedSelfServiceKeys={removedSelfServiceKeys as any}
		readOnly={!canEdit}
		bind:selectedKeys
		bind:selectedCustodies
		bind:removedSelfServiceConfirmed
	/>

	<ProfileAssignmentFlags
		{isAssignableTriage}
		{isAssignableMapping}
		{triageMissingLabels}
		{mappingMissingLabels}
		{isSaving}
		readOnly={!canEdit}
		onflagchange={setAssignmentFlag}
	/>

	{#if saveError}
		<p class="form-error" role="alert">{saveError}</p>
	{/if}

	<div class="actions">
		<Button
			variant="outline-neutral"
			onclick={() => (onback ? onback() : goto('/usuarios?tab=perfis'))}
		>
			Voltar
		</Button>
		{#if canEdit}
			<Button variant="primary" loading={isSaving} onclick={handleSave}>Salvar alterações</Button>
		{/if}
	</div>
</section>

<style>
	.permissions-form {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
	}
	.form-error {
		margin: 0;
		padding: var(--spacing-sm) var(--spacing-md);
		border-radius: var(--radius-sm);
		background: var(--status-error-bg);
		color: var(--status-red);
	}
	.actions {
		display: flex;
		justify-content: flex-end;
		gap: var(--spacing-sm);
	}
</style>
