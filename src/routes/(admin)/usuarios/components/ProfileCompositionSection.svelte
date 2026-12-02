<script lang="ts">
	import { untrack } from 'svelte';
	import type { SessionUser } from '$lib/types/auth';
	import type { PermissionCustody, PermissionKey } from '$lib/types/permission';
	import { custodyLabels } from '$lib/utils/profile-labels';
	import type { ProfileKeyCatalog } from '$lib/types/profile';
	import { permissionLabel } from '$lib/services/profiles/permission-ui';
	import {
		SELF_SERVICE_CONSEQUENCES,
		dependentsOf,
		expandWithDependencies,
		grantableCustodies,
		isSelfServiceKey,
		ungrantableDependencies,
		type CatalogResource,
		type MissingDependency,
		type SelfServiceKey
	} from '$lib/services/profiles/profile-editor.rules';

	interface Props {
		resources: CatalogResource[];
		catalog: ProfileKeyCatalog;
		user: SessionUser;
		canEditComposition: boolean;
		isCompositionLocked: boolean;
		compositionLimit: number;
		isSaving: boolean;
		missingDependencies: readonly MissingDependency[];
		removedSelfServiceKeys: readonly SelfServiceKey[];
		readOnly?: boolean;
		selectedKeys?: PermissionKey[];
		selectedCustodies?: Partial<Record<PermissionKey, PermissionCustody>>;
		removedSelfServiceConfirmed?: SelfServiceKey[];
		oncompositionchange?: () => void;
	}

	let {
		resources,
		catalog,
		user,
		canEditComposition,
		isCompositionLocked,
		compositionLimit,
		isSaving,
		missingDependencies,
		removedSelfServiceKeys,
		readOnly = false,
		selectedKeys = $bindable([]),
		selectedCustodies = $bindable({}),
		removedSelfServiceConfirmed = $bindable([]),
		oncompositionchange
	}: Props = $props();

	const canEdit = $derived(canEditComposition && !readOnly);

	const catalogKeys = $derived(resources.flatMap((resource) => resource.keys));

	let dependencyFeedback = $state('');

	const selectedGroupCount = $derived(
		resources.filter((resource) => resource.keys.some((entry) => selectedKeys.includes(entry.key)))
			.length
	);

	function setKeySelected(key: PermissionKey, checked: boolean): void {
		if (!checked) {
			const dependents = dependentsOf(key, selectedKeys, catalogKeys);
			if (dependents.length > 0) {
				dependencyFeedback = `Remova primeiro as permissões que exigem ${permissionLabel(key)}: ${dependents
					.map(permissionLabel)
					.join(', ')}.`;
				return;
			}

			dependencyFeedback = '';
			oncompositionchange?.();
			selectedKeys = selectedKeys.filter((item) => item !== key);
			removedSelfServiceConfirmed = removedSelfServiceConfirmed.filter((item) => item !== key);
			return;
		}

		const blockedDependencies = ungrantableDependencies(user, key, catalog);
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

		oncompositionchange?.();
		selectedKeys = nextKeys;
		removedSelfServiceConfirmed = removedSelfServiceConfirmed.filter((item) => item !== key);

		if (included.length > 0) {
			dependencyFeedback = `Incluímos automaticamente: ${included.map(permissionLabel).join(', ')}.`;
		} else {
			dependencyFeedback = '';
		}
	}
</script>

<section class="form-section" aria-labelledby="composition-title">
	<div class="section-heading">
		<div>
			<h4 id="composition-title">Composição de permissões</h4>
			<p>
				Selecione até {compositionLimit} permissões. As permissões que sua conta não possui ficam bloqueadas
				e não podem ser concedidas.
			</p>
		</div>
		<span class="composition-limit">
			{selectedKeys.length}/{compositionLimit}
		</span>
	</div>
	<p class="composition-summary">
		{selectedKeys.length}/{compositionLimit} permissões em {selectedGroupCount} grupos
	</p>
	{#if isCompositionLocked}
		<p class="composition-lock-note" role="note">
			A composição está bloqueada porque sua conta não pode conceder todas as permissões deste
			perfil. Você ainda pode alterar o nome, a descrição e as flags de atribuição.
		</p>
	{/if}
	{#if resources.length === 0}
		<p class="catalog-empty">O catálogo não contém permissões disponíveis.</p>
	{:else}
		<div class="table-scroll">
			<table class="composition-table">
				<caption class="sr-only">Composição de permissões do perfil</caption>
				<thead>
					<tr>
						<th scope="col">Permissão</th>
						<th scope="col">Escopo</th>
					</tr>
				</thead>
				<tbody>
					{#each resources as resource (resource.id)}
						{@const selectedCount = resource.keys.filter((entry) =>
							selectedKeys.includes(entry.key)
						).length}
						<tr class="resource-group-header">
							<th scope="rowgroup" colspan="2">
								{resource.label} ({selectedCount}/{resource.keys.length})
							</th>
						</tr>
						{#each resource.keys as entry (entry.key)}
							{@const checked = selectedKeys.includes(entry.key)}
							{@const availableCustodies = grantableCustodies(user, entry.key, catalog)}
							{@const canGrant = availableCustodies.length > 0}
							{@const dependents = checked
								? dependentsOf(entry.key, selectedKeys, catalogKeys)
								: []}
							{@const requiredBy = dependents.length > 0}
							{@const blockedDependencies =
								!checked && canGrant ? ungrantableDependencies(user, entry.key, catalog) : []}
							{@const custodySelector =
								checked && !entry.fixedCustody && availableCustodies.length > 1}
							<tr
								class={[
									'permission-row',
									{
										blocked: !canGrant || !canEdit || blockedDependencies.length > 0
									}
								]}
							>
								<td>
									<label class="permission-choice">
										<input
											type="checkbox"
											{checked}
											disabled={isSaving ||
												!canGrant ||
												!canEdit ||
												requiredBy ||
												blockedDependencies.length > 0 ||
												(!checked && selectedKeys.length >= compositionLimit)}
											onchange={(event) => setKeySelected(entry.key, event.currentTarget.checked)}
										/>
										<span>
											<strong>{entry.label}</strong>
											{#if entry.description}
												<span class="permission-description">{entry.description}</span>
											{/if}
											<code>{entry.key}</code>
											{#if requiredBy}
												<small class="requirement-note">
													Exigida por {dependents.map(permissionLabel).join(', ')}.
												</small>
											{/if}
											{#if !canGrant}
												<small class="blocked-note">
													Sua conta não possui a permissão e o escopo necessários para concedê-la.
												</small>
											{/if}
											{#if blockedDependencies.length > 0}
												<small class="blocked-note">
													Depende de {blockedDependencies.map(permissionLabel).join(', ')}, que sua
													conta não pode conceder.
												</small>
											{/if}
										</span>
									</label>
								</td>
								<td>
									{#if custodySelector}
										<label class="custody-field">
											<span>Escopo</span>
											<select
												aria-label={`Escopo de ${entry.key}`}
												value={selectedCustodies[entry.key] ?? availableCustodies[0]}
												disabled={isSaving || !canEdit}
												onchange={(event) => {
													const custody = availableCustodies.find(
														(availableCustody) => availableCustody === event.currentTarget.value
													);
													if (!custody) return;

													oncompositionchange?.();
													selectedCustodies = {
														...selectedCustodies,
														[entry.key]: custody
													};
												}}
											>
												{#each availableCustodies as custody (custody)}
													<option value={custody}>{custodyLabels[custody]}</option>
												{/each}
											</select>
										</label>
									{:else if checked && entry.fixedCustody}
										<span class="fixed-custody">Escopo fixo: {entry.fixedCustody}</span>
									{/if}
									{#if checked && isSelfServiceKey(entry.key)}
										<span class="self-service-note">Autoatendimento</span>
									{/if}
								</td>
							</tr>
						{/each}
					{/each}
				</tbody>
			</table>
		</div>
	{/if}

	<p class="dependency-guidance" role="status" aria-live="polite">{dependencyFeedback}</p>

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
					<span>Confirmo que ao remover <code>{key}</code>, {SELF_SERVICE_CONSEQUENCES[key]}</span>
				</label>
			{/each}
		</div>
	{/if}
</section>

<style>
	.form-section {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		padding-top: var(--spacing-md);
		border-top: var(--border-default);
	}
	.section-heading {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--spacing-sm);
	}
	.section-heading h4 {
		margin: 0 0 4px;
		color: var(--heading-color);
		font: var(--h4);
	}
	.section-heading p {
		margin: 0;
		color: var(--gray);
		font: var(--paragrafo);
	}
	.composition-limit {
		flex-shrink: 0;
		color: var(--secondary-color);
		font: var(--label);
	}
	.composition-summary {
		margin: 0;
		color: var(--gray);
		font: var(--paragrafo);
	}
	.table-scroll {
		overflow-x: auto;
		border: var(--border-default);
		border-radius: var(--radius-sm);
	}
	.composition-table {
		width: 100%;
		border-collapse: collapse;
	}
	.composition-table th,
	.composition-table td {
		padding: var(--spacing-sm);
		border-bottom: var(--border-default);
		text-align: left;
		vertical-align: top;
	}
	.composition-table thead th {
		background: var(--background-color);
		color: var(--gray);
		font: var(--label);
		font-size: 11px;
		text-transform: uppercase;
	}
	.resource-group-header th {
		background: var(--tint);
		color: var(--heading-color);
		font: var(--label);
	}
	.permission-row.blocked {
		background: var(--background-color);
	}
	.permission-choice {
		display: flex;
		align-items: flex-start;
		gap: var(--spacing-sm);
		min-width: 0;
		cursor: pointer;
	}
	.permission-choice > span {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.permission-choice strong {
		color: var(--black);
		font: var(--label);
	}
	.permission-description {
		color: var(--gray);
		font: var(--paragrafo);
		font-size: 12px;
	}
	.permission-choice code {
		color: var(--secondary-color);
		font-size: 11px;
	}
	.permission-choice small {
		color: var(--gray);
		font-size: 12px;
	}
	.blocked-note {
		color: var(--status-red);
	}
	.requirement-note {
		color: var(--secondary-color);
	}
	.custody-field {
		display: flex;
		flex-direction: column;
		gap: 3px;
		color: var(--gray);
		font-size: 11px;
	}
	select {
		min-width: 110px;
		padding: 5px 7px;
		border: var(--border-default);
		border-radius: var(--radius-sm);
		background: var(--white);
		color: var(--black);
		font: var(--paragrafo);
		font-size: 12px;
	}
	.fixed-custody,
	.self-service-note {
		color: var(--gray);
		font-size: 11px;
	}
	.self-service-note {
		color: var(--secondary-color);
	}
	.composition-lock-note,
	.dependency-guidance {
		margin: 0;
		padding: var(--spacing-sm) var(--spacing-md);
		border-radius: var(--radius-sm);
		background: var(--background-color);
		color: var(--gray);
	}
	.dependency-guidance {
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
	.catalog-empty {
		margin: 0;
		color: var(--gray);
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
</style>
