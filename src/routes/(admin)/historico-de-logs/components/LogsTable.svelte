<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import { getActionLabel } from '$lib/audit/audit-labels';
	import type { AuditHistorySummary } from '$lib/types/audit';
	const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
		timeZone: 'America/Sao_Paulo',
		dateStyle: 'short',
		timeStyle: 'medium'
	});

	interface Props {
		logs: AuditHistorySummary[];
		onselect: (auditId: number) => void;
	}

	let { logs, onselect }: Props = $props();

	function actorName(log: AuditHistorySummary): string {
		if (log.actor.kind === 'system') return 'Sistema';
		return log.actor.displayName ?? '—';
	}
</script>

<div class="table-wrapper">
	<table>
		<colgroup>
			<col class="col-date" />
			<col class="col-actor" />
			<col class="col-action" />
			<col />
			<col class="col-detail" />
		</colgroup>

		<thead>
			<tr>
				<th scope="col">Data e hora (Brasília)</th>
				<th scope="col">Usuário</th>
				<th scope="col">Tipo de ação</th>
				<th scope="col">Descrição</th>
				<th class="detail-header">
					<span class="sr-only">Detalhes</span>
				</th>
			</tr>
		</thead>

		<tbody>
			{#each logs as log (log.audit_id)}
				<tr>
					<td class="date-cell">{dateFormatter.format(new Date(log.occurred_at))}</td>
					<td>{actorName(log)}</td>
					<td>{getActionLabel(log.action_type)}</td>
					<td>{log.description}</td>

					<td class="detail-cell">
						<button
							type="button"
							class="detail-button"
							aria-label={`Ver detalhes do log #${log.audit_id}`}
							onclick={() => onselect(log.audit_id)}
						>
							<Icon iconName="visibility" iconSize="md" />
						</button>
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.table-wrapper {
		width: 100%;
		max-width: 100%;

		overflow-x: auto;

		background-color: var(--white);
	}

	table {
		width: 100%;

		min-width: 820px;

		table-layout: fixed;

		border-collapse: collapse;
	}

	.col-action {
		width: 22%;
	}

	.col-actor {
		width: 20%;
	}

	.col-date {
		width: 20%;
	}

	.col-detail {
		width: 8%;
	}

	th {
		padding: var(--spacing-sm) var(--spacing-md);

		background-color: var(--background-color);

		border-bottom: var(--border-default);

		color: var(--gray);

		font: var(--label);

		font-size: 11px;

		text-align: left;

		text-transform: uppercase;
	}

	td {
		padding: var(--spacing-md);

		border-bottom: var(--border-default);

		vertical-align: middle;
		overflow-wrap: anywhere;
		font: var(--paragrafo);
	}

	tbody tr:last-child td {
		border-bottom: none;
	}

	tbody tr:hover {
		background-color: var(--background-color);
	}

	.date-cell {
		color: var(--gray);
		font: var(--paragrafo);
		font-size: 13px;
		white-space: nowrap;
	}

	.detail-header,
	.detail-cell {
		text-align: center;
	}

	.detail-button {
		width: 34px;
		height: 34px;

		display: inline-flex;
		align-items: center;
		justify-content: center;

		border: none;

		border-radius: var(--radius-sm);

		background: transparent;

		color: var(--gray);

		cursor: pointer;

		transition: var(--transition-default);
	}

	.detail-button:hover {
		background-color: var(--tint);

		color: var(--primary-color);
	}

	.detail-button:focus-visible {
		outline: 2px solid var(--secondary-color);

		outline-offset: 2px;
	}
</style>
