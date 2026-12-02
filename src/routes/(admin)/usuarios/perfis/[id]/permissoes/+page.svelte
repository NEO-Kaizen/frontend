<script lang="ts">
	import { goto } from '$app/navigation';
	import ProfilePermissionsForm from '../../../components/ProfilePermissionsForm.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

{#key data.profile.id}
	<main class="content-container">
		<a class="back-link" href="/usuarios?tab=perfis">← Voltar para perfis</a>
		<h1>Permissões do perfil</h1>

		{#if data.profileResult && !data.profileResult.ok}
			<p class="error-state" role="alert">
				{data.profileResult.error.message}
			</p>
		{:else if data.catalogResult && !data.catalogResult.ok}
			<p class="error-state" role="alert">
				{data.catalogResult.error.message}
			</p>
		{:else if data.profile && data.catalog}
			<ProfilePermissionsForm
				profile={data.profile}
				catalog={data.catalog}
				user={data.user}
				canEdit={data.canEdit}
				onback={() => goto('/usuarios?tab=perfis')}
			/>
		{:else}
			<p class="error-state" role="alert">Não foi possível carregar o perfil.</p>
		{/if}
	</main>
{/key}

<style>
	.back-link {
		display: inline-block;
		margin-bottom: var(--spacing-md);
		color: var(--secondary-color);
		text-decoration: none;
	}
	.error-state {
		color: var(--status-red);
	}
</style>
