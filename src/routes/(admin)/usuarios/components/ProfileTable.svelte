<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import type { SessionUser } from '$lib/types/auth';
	import type { Permission } from '$lib/types/permission';
	import type { Profile } from '$lib/types/profile';
	import { permissionLabel, resourceLabel } from '$lib/services/profiles/permission-ui';
	import { custodyLabels, profileDisplayName } from '$lib/utils/profile-labels';
	import { canEditProfile, canGrantCustody } from '$lib/utils/permission-checks';
	import { profileStatusRestriction } from '$lib/services/profiles/profile-status.service';

	interface Props {
		profiles: Profile[];
		canManage: boolean;
		user: SessionUser;
		onedit: (profile: Profile) => void;
		onduplicate: (profile: Profile) => void;
		onstatus: (profile: Profile) => void;
	}

	interface PermissionGroup {
		id: string;
		label: string;
		items: Permission[];
	}

	let { profiles, canManage, user, onedit, onduplicate, onstatus }: Props = $props();
	const uid = $props.id();
	const PERMISSION_PREVIEW_MAX_HEIGHT = 120;

	let requestedProfileId = $state<string | null>(null);
	let showAllPermissions = $state(false);
	let permissionContentHeight = $state(0);

	// Se o perfil expandido sair da lista filtrada, o id derivado volta a ser
	// nulo — o estado não aponta mais para um perfil inexistente.
	const expandedProfile = $derived(profiles.find((item) => item.id === requestedProfileId) ?? null);
	const expandedProfileId = $derived(expandedProfile?.id ?? null);

	function groupPermissions(permissions: Permission[]): PermissionGroup[] {
		const groups: Record<string, PermissionGroup> = {};
		for (const permission of permissions) {
			const id = permission.key.split(':')[0] || 'permissions';
			let group = groups[id];
			if (!group) {
				group = { id, label: resourceLabel(id), items: [] };
				groups[id] = group;
			}
			group.items.push(permission);
		}

		return Object.values(groups);
	}

	const expandedGroups = $derived(
		expandedProfile ? groupPermissions(expandedProfile.permissions) : []
	);

	const expandedNeedsClamp = $derived(permissionContentHeight > PERMISSION_PREVIEW_MAX_HEIGHT + 1);

	function toggleProfilePermissions(profileId: string) {
		requestedProfileId = requestedProfileId === profileId ? null : profileId;
		showAllPermissions = false;
	}

	const authorityRestrictionSuffix = 'O servidor continua sendo a autoridade final de autorização.';
	const duplicateRestrictionMessage =
		'Não é possível duplicar: sua conta não pode conceder todas as permissões e escopos herdados deste perfil.';

	function canDuplicateProfile(profile: Profile): boolean {
		return (
			canEditProfile(user, profile) &&
			profile.permissions.every((requestedPermission) =>
				user.permissions.some(
					(actorPermission) =>
						actorPermission.key === requestedPermission.key &&
						canGrantCustody(actorPermission.custody, requestedPermission.custody)
				)
			)
		);
	}
</script>

{#if profiles.length === 0}
	<p class="empty-state" role="status">Nenhum perfil encontrado.</p>
{:else}
	<div class="table-scroll">
		<table>
			<caption class="sr-only">Perfis de acesso</caption>
			<thead>
				<tr>
					<th scope="col">Perfil</th>
					<th scope="col">Permissões</th>
					<th scope="col">Atribuições</th>
					<th scope="col" class="users-header">Usuários</th>
					{#if canManage}
						<th scope="col" class="actions-header"><span class="sr-only">Ações</span></th>
					{/if}
				</tr>
			</thead>
			<tbody>
				{#each profiles as profile (profile.id)}
					{@const canDuplicate = canDuplicateProfile(profile)}
					{@const canEdit = canEditProfile(user, profile)}
					{@const displayName = profileDisplayName(profile)}
					{@const editReason = canEdit
						? ''
						: `Seu perfil não tem autoridade suficiente para editar este perfil. ${authorityRestrictionSuffix}`}
					{@const duplicateReason = !canEdit
						? `Seu perfil não tem autoridade suficiente para duplicar este perfil. ${authorityRestrictionSuffix}`
						: canDuplicate
							? ''
							: duplicateRestrictionMessage}
					{@const statusRestriction = profileStatusRestriction(profile, { canEdit })}
					{@const statusAction = profile.isActive ? 'Desativar' : 'Ativar'}
					{@const editReasonId = `${uid}-edit-${profile.id}`}
					{@const duplicateReasonId = `${uid}-duplicate-${profile.id}`}
					{@const statusReasonId = `${uid}-status-${profile.id}`}
					{@const permissionCount = profile.permissions.length}
					{@const isExpanded = expandedProfileId === profile.id}
					{@const permissionsLabel = `${permissionCount} ${permissionCount === 1 ? 'permissão' : 'permissões'}`}
					<tr>
						<th scope="row">
							<div class="profile-cell">
								<span class={['status-dot', { active: profile.isActive }]} aria-hidden="true"
								></span>
								<div class="profile-info">
									<div class="name-line">
										<strong>{displayName}</strong>
										{#if profile.isRoot}
											<span class="system-badge" title="Perfil de sistema">Sistema</span>
										{/if}
									</div>
									{#if profile.description}
										<span class="description" title={profile.description}
											>{profile.description}</span
										>
									{/if}
									<span class="status-text">{profile.isActive ? 'Ativo' : 'Inativo'}</span>
								</div>
							</div>
						</th>
						<td class="composition-cell">
							{#if permissionCount > 0}
								<button
									type="button"
									id={`profile-permissions-toggle-${profile.id}`}
									class="composition-toggle"
									aria-expanded={isExpanded}
									aria-controls={`profile-permissions-${profile.id}`}
									aria-label={`${isExpanded ? 'Ocultar' : 'Mostrar'} ${permissionsLabel} do perfil ${displayName}`}
									onclick={() => toggleProfilePermissions(profile.id)}
								>
									{permissionsLabel}
									<span
										class={['composition-chevron', { expanded: isExpanded }]}
										aria-hidden="true"
									>
										<Icon iconName="expandMore" iconSize="sm" />
									</span>
								</button>
								{#if isExpanded}
									<div
										id={`profile-permissions-${profile.id}`}
										class={[
											'permission-list',
											{ clamped: expandedNeedsClamp && !showAllPermissions }
										]}
										style:max-height={expandedNeedsClamp && !showAllPermissions
											? `${PERMISSION_PREVIEW_MAX_HEIGHT}px`
											: undefined}
										role="region"
										aria-label={`Permissões do perfil ${displayName}`}
									>
										<div
											class="permission-list-content"
											bind:clientHeight={permissionContentHeight}
										>
											{#each expandedGroups as group (group.id)}
												<section class="permission-group" aria-label={group.label}>
													<h3 class="permission-group-title">
														<span>{group.label}</span>
														<span class="permission-group-count">
															{group.items.length}
															{group.items.length === 1 ? 'permissão' : 'permissões'}
														</span>
													</h3>
													<ul role="list">
														{#each group.items as permission (permission.key)}
															<li>
																<span class="permission-name"
																	>{permissionLabel(permission.key)}</span
																>
																<span class="permission-scope"
																	>{custodyLabels[permission.custody]}</span
																>
															</li>
														{/each}
													</ul>
												</section>
											{/each}
										</div>
									</div>
									{#if expandedNeedsClamp}
										<button
											type="button"
											class="permission-more"
											aria-expanded={showAllPermissions}
											aria-controls={`profile-permissions-${profile.id}`}
											onclick={() => (showAllPermissions = !showAllPermissions)}
										>
											{showAllPermissions ? 'Ver menos' : 'Ver mais'}
										</button>
									{/if}
								{/if}
							{:else}
								<span class="muted">Nenhuma permissão</span>
							{/if}
						</td>
						<td class="assignments-cell">
							{#if profile.isAssignableTriage || profile.isAssignableMapping}
								<div class="flags">
									{#if profile.isAssignableTriage}
										<span class="flag">Triagem</span>
									{/if}
									{#if profile.isAssignableMapping}
										<span class="flag">Mapeamento</span>
									{/if}
								</div>
							{:else}
								<span class="muted" aria-label="Sem atribuições">—</span>
							{/if}
						</td>
						<td class="users-cell">{profile.userCount}</td>
						{#if canManage}
							<td class="actions-cell">
								<div class="row-actions">
									<span class="action-wrapper">
										<button
											type="button"
											class="icon-action"
											aria-disabled={!canEdit}
											aria-label={`Editar perfil ${displayName}`}
											aria-describedby={editReason ? editReasonId : undefined}
											onclick={() => {
												if (canEdit) onedit(profile);
											}}
										>
											<Icon iconName="edit" iconSize="sm" />
										</button>
										{#if editReason}
											<span role="tooltip" id={editReasonId} class="action-reason">
												{editReason}
											</span>
										{/if}
									</span>
									<span class="action-wrapper">
										<button
											type="button"
											class="icon-action"
											aria-disabled={!canDuplicate}
											aria-label={`Duplicar perfil ${displayName}`}
											aria-describedby={duplicateReason ? duplicateReasonId : undefined}
											onclick={() => {
												if (canDuplicate) onduplicate(profile);
											}}
										>
											<Icon iconName="content_copy" iconSize="sm" />
										</button>
										{#if duplicateReason}
											<span role="tooltip" id={duplicateReasonId} class="action-reason">
												{duplicateReason}
											</span>
										{/if}
									</span>
									<span class="action-wrapper">
										<button
											type="button"
											class={[
												'icon-action',
												{ danger: profile.isActive, success: !profile.isActive }
											]}
											aria-disabled={statusRestriction.blocked}
											aria-label={`${statusAction} perfil ${displayName}`}
											aria-describedby={statusRestriction.tableMessage ? statusReasonId : undefined}
											onclick={() => {
												if (!statusRestriction.blocked) onstatus(profile);
											}}
										>
											<Icon iconName={profile.isActive ? 'block' : 'lockOpen'} iconSize="sm" />
										</button>
										{#if statusRestriction.tableMessage}
											<span role="tooltip" id={statusReasonId} class="action-reason">
												{statusRestriction.tableMessage}
											</span>
										{/if}
									</span>
								</div>
							</td>
						{/if}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{/if}

<style>
	.table-scroll {
		overflow-x: auto;
		border: var(--border-default);
		border-radius: var(--radius-sm);
	}
	table {
		width: 100%;
		min-width: 760px;
		border-collapse: collapse;
	}
	th,
	td {
		padding: var(--spacing-md);
		border-bottom: var(--border-default);
		text-align: left;
		vertical-align: middle;
	}
	thead th {
		padding: var(--spacing-sm) var(--spacing-md);
		background: var(--background-color);
		color: var(--gray);
		font: var(--label);
		font-size: 11px;
		text-transform: uppercase;
	}
	tbody tr:last-child th,
	tbody tr:last-child td {
		border-bottom: 0;
	}
	tbody th {
		font-weight: 400;
	}
	.profile-cell {
		display: flex;
		align-items: flex-start;
		gap: var(--spacing-sm);
		min-width: 0;
	}
	.profile-info {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}
	.name-line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--spacing-xs);
	}
	.name-line strong {
		color: var(--heading-color);
	}
	.status-dot {
		width: 8px;
		height: 8px;
		margin-top: 6px;
		flex-shrink: 0;
		border-radius: 50%;
		background: var(--gray);
	}
	.status-dot.active {
		background: var(--status-green);
	}
	.status-text {
		color: var(--status-neutral);
		font-size: 11px;
		line-height: 1.4;
	}
	.system-badge {
		padding: 1px 6px;
		border: 1px solid var(--border-color);
		border-radius: 999px;
		color: var(--gray);
		font: var(--label);
		font-size: 10px;
		white-space: nowrap;
	}
	.description {
		display: block;
		overflow: hidden;
		color: var(--gray);
		font-size: 12px;
		line-height: 1.4;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.composition-cell {
		width: 340px;
		max-width: 340px;
	}
	.composition-toggle {
		display: inline-flex;
		align-items: center;
		white-space: nowrap;

		gap: var(--spacing-xs);

		padding: var(--spacing-xs) var(--spacing-sm);

		border: var(--border-default);
		border-radius: var(--radius-sm);

		background-color: var(--white);
		color: var(--secondary-color);

		font: var(--label);

		cursor: pointer;
		transition: var(--transition-default);
	}
	.composition-toggle:hover {
		border-color: var(--secondary-color);
		background-color: var(--tint);
		color: var(--primary-color);
	}
	.composition-toggle:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}
	.composition-chevron {
		display: inline-flex;
		transition: transform 150ms ease;
	}
	.composition-chevron.expanded {
		transform: rotate(180deg);
	}
	.permission-list {
		position: relative;
		width: 100%;
		max-width: 100%;
		min-width: 0;
		margin-top: var(--spacing-xs);
	}
	.permission-list.clamped {
		overflow: hidden;
	}
	.permission-list.clamped::after {
		content: '';
		position: absolute;
		right: 0;
		bottom: 0;
		left: 0;
		height: 24px;
		background: linear-gradient(to bottom, transparent, var(--background-color));
		pointer-events: none;
	}
	.permission-group + .permission-group {
		margin-top: var(--spacing-sm);
		padding-top: var(--spacing-sm);
		border-top: 1px solid color-mix(in srgb, var(--border-color) 75%, transparent);
	}
	.permission-group-title {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 4px var(--spacing-sm);
		margin: 0 0 4px;
		padding-bottom: 4px;
		border-bottom: 1px solid color-mix(in srgb, var(--border-color) 75%, transparent);
		color: var(--heading-color);
		font: var(--h4);
		font-size: 12px;
		line-height: 1.4;
	}
	.permission-group-title > span:first-child {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.permission-group-count {
		flex-shrink: 0;
		color: var(--gray);
		font: var(--label);
		font-size: 10px;
	}
	.permission-group ul {
		display: flex;
		flex-direction: column;
		gap: 0;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.permission-group li {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: 4px var(--spacing-sm);
		min-width: 0;
		padding: 5px 0;
	}
	.permission-group li + li {
		border-top: 1px solid color-mix(in srgb, var(--border-color) 65%, transparent);
	}
	.permission-name {
		min-width: 0;
		color: var(--black);
		font-size: 11px;
		line-height: 1.45;
		overflow-wrap: anywhere;
	}
	.permission-scope {
		flex-shrink: 0;
		padding: 1px 6px;
		border-radius: 999px;
		background-color: var(--tint);
		color: var(--secondary-color);
		font-size: 10px;
		line-height: 1.5;
	}
	.permission-more {
		margin-top: 6px;
		padding: 3px 8px;
		border: 1px solid var(--border-color);
		border-radius: var(--radius-sm);
		background-color: var(--white);
		color: var(--secondary-color);
		font: var(--label);
		font-size: 11px;
		line-height: 1.4;
		cursor: pointer;
	}
	.permission-more:hover {
		border-color: var(--secondary-color);
		background-color: var(--tint);
		color: var(--primary-color);
	}
	.permission-more:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}
	.assignments-cell {
		white-space: nowrap;
	}
	.flags {
		display: flex;
		flex-wrap: wrap;
		gap: var(--spacing-xs);
	}
	.flag {
		padding: 2px 7px;
		border-radius: 999px;
		background: var(--background-color);
		color: var(--text-color-secondary);
		font: var(--label);
		font-size: 11px;
	}
	.users-header,
	.users-cell {
		text-align: center;
	}
	.users-cell {
		color: var(--gray);
	}
	.actions-header,
	.actions-cell {
		text-align: right;
	}
	.row-actions {
		display: inline-flex;
		align-items: flex-start;
		gap: 2px;
	}
	.action-wrapper {
		display: inline-flex;
		flex-direction: column;
		align-items: center;
	}
	.action-reason {
		display: none;
		width: min(220px, 60vw);
		padding: var(--spacing-sm);
		border: var(--border-default);
		border-radius: var(--radius-sm);
		background: var(--background-color);
		color: var(--status-neutral);
		font-size: 11px;
		line-height: 1.4;
		text-align: left;
		white-space: normal;
	}
	.action-wrapper:hover .action-reason,
	.action-wrapper:focus-within .action-reason {
		display: block;
	}
	.icon-action {
		width: 32px;
		height: 32px;

		display: inline-flex;
		align-items: center;
		justify-content: center;

		border: 1px solid transparent;
		border-radius: var(--radius-sm);

		background: transparent;
		color: var(--gray);

		cursor: pointer;
		transition: var(--transition-default);
	}
	.icon-action:hover:not([aria-disabled='true']) {
		background: var(--background-color);
		color: var(--primary-color);
	}
	.icon-action:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 1px;
	}
	.icon-action[aria-disabled='true'] {
		cursor: not-allowed;
		opacity: 0.4;
	}
	.icon-action.danger:hover:not([aria-disabled='true']) {
		background: var(--status-error-bg);
		color: var(--status-red);
	}
	.icon-action.success:hover:not([aria-disabled='true']) {
		background: var(--status-green-bg);
		color: var(--status-green);
	}
	.muted {
		color: var(--gray);
		font-size: 12px;
	}
	.empty-state {
		margin: 0;
		padding: var(--spacing-xl);
		color: var(--gray);
		text-align: center;
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}
	@media (prefers-reduced-motion: reduce) {
		.composition-toggle,
		.composition-chevron,
		.icon-action {
			transition: none;
		}
	}
</style>
