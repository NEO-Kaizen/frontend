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
		min-width: 0;
		min-height: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		padding: clamp(24px, 5vh, 64px) var(--spacing-md);
	}

	.content-container {
		width: 100%;
		max-width: 1120px;
		margin: 0;
		padding: 0;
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

	@media (max-width: 560px) {
		.login-page {
			padding: var(--spacing-md) var(--spacing-sm);
		}
	}
</style>
