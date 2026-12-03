<script lang="ts">
	import LoginForm from '$lib/components/forms/LoginForm.svelte';
</script>

<div class="login-page">
	<main class="content-container">
		<LoginForm />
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

	@media (max-width: 560px) {
		.login-page {
			padding: var(--spacing-md) var(--spacing-sm);
		}
	}
</style>
