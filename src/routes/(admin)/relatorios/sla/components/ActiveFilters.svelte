<script lang="ts">
	import type { SlaReportFilterOptions, SlaReportQuery } from '$lib/types/sla-report';
	import { formatShortDate } from '$lib/utils/dates';

	interface Props {
		filters: SlaReportQuery;
		options: SlaReportFilterOptions | null;
	}

	let { filters, options }: Props = $props();
	const labelId = $props.id();

	// Filtros aplicados (os da URL) — são os que valem para a tela e para o CSV,
	// mesmo que o formulário tenha sido editado e ainda não aplicado.
	const labels = $derived.by(() => {
		const items: string[] = [];

		if (filters.from) items.push(`Criadas a partir de ${formatShortDate(filters.from)}`);
		if (filters.to) items.push(`Criadas até ${formatShortDate(filters.to)}`);

		const category = options?.categories.find((option) => String(option.id) === filters.categoryId);
		if (category) items.push(`Categoria: ${category.name}`);

		if (filters.priorityId === 'unassigned') {
			items.push('Prioridade: Não priorizada');
		} else {
			const priority = options?.priorities.find(
				(option) => String(option.id) === filters.priorityId
			);
			if (priority) items.push(`Prioridade: ${priority.label}`);
		}

		return items;
	});
</script>

{#if labels.length > 0}
	<div class="active-filters">
		<span class="label" id={labelId}>Filtros aplicados</span>
		<ul aria-labelledby={labelId}>
			{#each labels as label (label)}
				<li>{label}</li>
			{/each}
		</ul>
	</div>
{/if}

<style>
	.active-filters {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--spacing-sm);
	}

	.label {
		font: var(--label);
		color: var(--gray);
	}

	ul {
		display: flex;
		flex-wrap: wrap;
		gap: var(--spacing-sm);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		padding: 4px 10px;
		font-size: 0.875rem;
		color: var(--primary-color);
		background: var(--status-blue-bg);
		border: 1px solid color-mix(in srgb, var(--secondary-color) 25%, transparent);
		border-radius: 999px;
	}
</style>
