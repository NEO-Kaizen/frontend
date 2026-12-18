<script lang="ts">
	// Estado vazio de um painel ou indicador do dashboard: sem registros no
	// período/agrupamento ou dado indisponível (ex.: SLA não configurado).
	interface Props {
		message: string;
		title?: string;
	}

	let { message, title = 'Sem dados no período' }: Props = $props();
</script>

<div class="empty-state">
	<p class="empty-title">{title}</p>
	<p>{message}</p>
</div>

<style>
	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--spacing-xs);
		min-height: 160px;
		padding: var(--spacing-lg);
		text-align: center;
		color: var(--gray);
		border: 1px dashed var(--border-color);
		border-radius: var(--radius-md);
	}

	.empty-title {
		font: var(--label);
		color: var(--text-color-primary);
	}
</style>
