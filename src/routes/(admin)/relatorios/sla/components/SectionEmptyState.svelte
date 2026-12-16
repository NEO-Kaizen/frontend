<script lang="ts">
	interface Props {
		message: string;
	}

	let { message }: Props = $props();
</script>

<p class="section-empty" role="status">{message}</p>

<style>
	.section-empty {
		margin: 0;
		padding: var(--spacing-md);
		border: var(--border-default);
		border-radius: var(--radius-sm);
		color: var(--gray);
		text-align: center;
	}
</style>
