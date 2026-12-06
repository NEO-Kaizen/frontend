<script lang="ts">
	import { page } from '$app/state';
	import LoginForm from '$lib/components/forms/LoginForm.svelte';

	const reason = $derived(page.url.searchParams.get('reason'));
</script>

<div class="login-page">
	<main class="content-container">
		<div class="login-card">
			{#if reason === 'idle'}
				<p class="session-notice" role="status">
					Sua sessão expirou por inatividade. Entre novamente para continuar.
				</p>
			{/if}
			<LoginForm />
		</div>
	</main>
</div>

<style>
	.login-page {
		width: 100%;
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		overflow: hidden;
	}

	.content-container {
		flex: 1;
		display: flex;
		justify-content: center;
		align-items: center;
	}

	.login-card {
		width: 100%;
		display: flex;
		flex-direction: column;
	}

	.session-notice {
		margin: 0 0 var(--spacing-md);
		padding: var(--spacing-sm) var(--spacing-md);
		border-radius: var(--radius-md);
		background-color: var(--primary-color);
		color: var(--on-primary);
		text-align: center;
		font: var(--label);
	}
</style>
