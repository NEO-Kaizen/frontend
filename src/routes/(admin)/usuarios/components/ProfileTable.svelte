<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import type { SessionUser } from '$lib/types/auth';
	import type { Profile } from '$lib/types/profile';
	import { profileDisplayName } from '$lib/utils/profile-labels';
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

	let { profiles, canManage, user, onedit, onduplicate, onstatus }: Props = $props();
	const uid = $props.id();

	let floatingTooltip = $state<{ text: string; top: number; left: number } | null>(null);

	function showFloatingTooltip(text: string, element: HTMLElement) {
		if (!text) return;
		const rect = element.getBoundingClientRect();
		floatingTooltip = {
			text,
			top: rect.bottom + 8,
			left: rect.left + rect.width / 2
		};
	}

	function hideFloatingTooltip() {
		floatingTooltip = null;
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
									class="composition-link"
									aria-disabled={!canEdit}
									aria-label={`Ver permissões do perfil ${displayName}`}
									onclick={() => {
										if (canEdit) onedit(profile);
									}}
								>
									{permissionsLabel}
									<Icon iconName="visibility" iconSize="sm" />
								</button>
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
											onmouseenter={(event) => showFloatingTooltip(editReason, event.currentTarget)}
											onmouseleave={hideFloatingTooltip}
											onfocus={(event) => showFloatingTooltip(editReason, event.currentTarget)}
											onblur={hideFloatingTooltip}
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
											onmouseenter={(event) =>
												showFloatingTooltip(duplicateReason, event.currentTarget)}
											onmouseleave={hideFloatingTooltip}
											onfocus={(event) => showFloatingTooltip(duplicateReason, event.currentTarget)}
											onblur={hideFloatingTooltip}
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
											onmouseenter={(event) =>
												showFloatingTooltip(statusRestriction.tableMessage, event.currentTarget)}
											onmouseleave={hideFloatingTooltip}
											onfocus={(event) =>
												showFloatingTooltip(statusRestriction.tableMessage, event.currentTarget)}
											onblur={hideFloatingTooltip}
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

{#if floatingTooltip}
	<div
		class="floating-tooltip"
		style:top="{floatingTooltip.top}px"
		style:left="{floatingTooltip.left}px"
	>
		{floatingTooltip.text}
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
		width: 200px;
		max-width: 200px;
	}
	.composition-link {
		display: inline-flex;
		align-items: center;
		gap: var(--spacing-xs);
		padding: var(--spacing-xs) var(--spacing-sm);
		border: var(--border-default);
		border-radius: var(--radius-sm);
		background-color: var(--white);
		color: var(--secondary-color);
		font: var(--label);
		text-decoration: none;
		cursor: pointer;
		transition: var(--transition-default);
	}
	.composition-link:hover {
		border-color: var(--secondary-color);
		background-color: var(--tint);
		color: var(--primary-color);
	}
	.composition-link:focus-visible {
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
		position: relative;
		display: inline-flex;
		flex-direction: column;
		align-items: center;
	}
	.action-reason {
		display: none;
		position: absolute;
		top: calc(100% + 8px);
		left: 50%;
		transform: translateX(-50%);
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
		z-index: 20;
		box-shadow: var(--regular-shadow);
	}
	.action-reason::after {
		content: '';
		position: absolute;
		bottom: 100%;
		left: 50%;
		transform: translateX(-50%);
		border: 6px solid transparent;
		border-bottom-color: var(--background-color);
	}
	/* O aviso flutuante é controlado por JS (floatingTooltip); o span inline
	   permanece apenas como fonte do texto para aria-describedby. */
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
	.floating-tooltip {
		position: fixed;
		transform: translateX(-50%);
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
		z-index: 1000;
		box-shadow: var(--regular-shadow);
		pointer-events: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.composition-link,
		.icon-action {
			transition: none;
		}
	}
</style>
