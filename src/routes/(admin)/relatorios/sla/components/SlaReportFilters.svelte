<script lang="ts">
	import { resolve } from '$app/paths';
	import Button from '$lib/components/Button.svelte';
	import type { SlaReportFilterOptions, SlaReportQuery } from '$lib/types/sla-report';

	interface Props {
		filters: SlaReportQuery;
		options: SlaReportFilterOptions | null;
		isFetching: boolean;
	}

	let { filters, options, isFetching }: Props = $props();

	const REPORT_PATH = resolve('/(admin)/relatorios/sla');
</script>

<!-- GET: os filtros ficam na URL e a página recarrega pelo load. -->
<form
	method="GET"
	action={REPORT_PATH}
	class="filters"
	aria-label="Filtros do relatório"
	data-sveltekit-noscroll
	data-sveltekit-keepfocus
>
	<label>
		<span>Criadas a partir de</span>
		<input type="date" name="from" value={filters.from ?? ''} />
	</label>

	<label>
		<span>Criadas até</span>
		<input type="date" name="to" value={filters.to ?? ''} />
	</label>

	<label>
		<span>Categoria</span>
		<select name="categoryId">
			<option value="">Todas as categorias</option>
			{#each options?.categories ?? [] as option (option.id)}
				<option value={option.id} selected={filters.categoryId === String(option.id)}>
					{option.name}
				</option>
			{/each}
		</select>
	</label>

	<label>
		<span>Prioridade</span>
		<select name="priorityId">
			<option value="">Todas as prioridades</option>
			{#each options?.priorities ?? [] as option (option.id)}
				<option value={option.id} selected={filters.priorityId === String(option.id)}>
					{option.label}
				</option>
			{/each}
			<option value="unassigned" selected={filters.priorityId === 'unassigned'}>
				Não priorizada
			</option>
		</select>
	</label>

	<div class="filter-actions">
		<Button type="submit" loading={isFetching}>Aplicar</Button>
		<a class="clear-filter" href={REPORT_PATH} data-sveltekit-noscroll>Limpar</a>
	</div>

	<p class="filters-hint">
		O período vale para os tempos por etapa e para as pausas, esperas e decisões. Os pontos de
		acúmulo e a coluna "Agora" mostram a situação atual e respeitam apenas categoria e prioridade.
	</p>
</form>

<style>
	.filters {
		display: grid;
		grid-template-columns: repeat(4, minmax(140px, 1fr)) auto;
		align-items: flex-end;
		gap: var(--spacing-sm);
		padding: var(--spacing-md);
		background: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-md);
		box-shadow: var(--regular-shadow);
	}

	label {
		display: flex;
		flex-direction: column;
		gap: 4px;
		color: var(--text-color-primary);
	}

	input,
	select {
		width: 100%;
		min-height: 42px;
		padding: var(--spacing-sm);
		font: var(--paragrafo);
		color: var(--text-color-primary);
		background: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-sm);
	}

	input:focus-visible,
	select:focus-visible,
	.clear-filter:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.filter-actions {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);
		min-height: 42px;
	}

	.clear-filter {
		padding: var(--spacing-sm);
		font: var(--button);
		color: var(--primary-color);
		text-decoration: none;
		border-radius: var(--radius-sm);
	}

	.clear-filter:hover {
		text-decoration: underline;
	}

	.filters-hint {
		grid-column: 1 / -1;
		font-size: 0.875rem;
		color: var(--gray);
	}

	@media (max-width: 1100px) {
		.filters {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		.filter-actions {
			grid-column: 1 / -1;
			justify-content: flex-end;
		}
	}

	@media (max-width: 760px) {
		.filters {
			grid-template-columns: 1fr;
		}

		.filter-actions {
			flex-direction: column;
		}

		.filter-actions :global(button),
		.clear-filter {
			width: 100%;
			text-align: center;
		}
	}
</style>
