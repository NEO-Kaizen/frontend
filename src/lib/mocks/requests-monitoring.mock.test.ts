import { describe, expect, it } from 'vitest';
import { getQueueMetricsMock, listQueueRequestsMock } from './requests.mock';
import { hasSlaMonitoring } from '$lib/utils/queue-monitoring';
import type { MonitoringFilter, QueueItem } from '$lib/types/queue';

const allQueue = () => listQueueRequestsMock({ page: 1, pageSize: 50 });
const filteredQueue = (monitoring: MonitoringFilter) =>
	listQueueRequestsMock({ page: 1, pageSize: 50, monitoring });

describe('requests.mock — conformidade RF01 da fila centralizada', () => {
	it('métricas expõe os quatro sinais distintos sem agregado attentionRequests', async () => {
		const metrics = await getQueueMetricsMock();

		expect(metrics.overdueRequests).toBe(2);
		expect(metrics.slaOverdueRequests).toBe(metrics.overdueRequests);
		expect(metrics.stoppedRequests).toBe(4);
		expect(metrics.slaIndeterminateRequests).toBe(3);
		expect(metrics.slaUnavailableRequests).toBe(0);
		expect(hasSlaMonitoring(metrics)).toBe(true);
		expect(metrics).not.toHaveProperty('attentionRequests');
	});

	it('itens da fila projetam sinais RF01 completos, independentes e coerentes', async () => {
		const { data } = await allQueue();
		const open = data.filter(
			(item): item is QueueItem & { monitoring: NonNullable<QueueItem['monitoring']> } =>
				item.monitoring !== null
		);
		const closed = data.filter((item) => item.monitoring === null);

		// 14 fixtures da fila + 2 fixtures RF02 encerradas.
		expect(data).toHaveLength(16);
		expect(open.length).toBe(12);
		expect(closed.length).toBe(4);
		const expectedOrders = new Map(
			[...data]
				.sort(
					(a, b) => a.createdAt.localeCompare(b.createdAt) || a.protocol.localeCompare(b.protocol)
				)
				.map((item, index) => [item.protocol, index + 1])
		);

		for (const item of open) {
			const signal = item.monitoring;
			expect(signal.entryOrder).toBe(expectedOrders.get(item.protocol));
			expect(signal.requiresAttention).toBe(signal.isStopped || signal.isSlaOverdue === true);
			expect(signal.ageMilliseconds).toBeGreaterThanOrEqual(0);
			expect(signal.idleMilliseconds).toBeGreaterThanOrEqual(0);
			expect(signal.ageMilliseconds - signal.idleMilliseconds).toBe(
				Date.parse(signal.lastActivityAt) - Date.parse(item.createdAt)
			);
			if (signal.slaState === 'valid') {
				expect(typeof signal.isSlaOverdue).toBe('boolean');
				expect(signal.slaClassification).not.toBeNull();
				expect(signal.slaReasons ?? null).toBeNull();
			} else {
				expect(signal.isSlaOverdue).toBeNull();
			}
		}

		// Parada e atraso não se confundem, nem com indeterminação.
		expect(
			open.some((item) => item.monitoring.isStopped && item.monitoring.isSlaOverdue === null)
		).toBe(true);
		expect(
			open.some((item) => item.monitoring.isStopped && item.monitoring.isSlaOverdue === true)
		).toBe(true);
		expect(
			open.some((item) => !item.monitoring.isStopped && item.monitoring.isSlaOverdue === true)
		).toBe(true);
	});

	it('filtro stopped retorna apenas paradas, inclusive com SLA indeterminado', async () => {
		const { data, total } = await filteredQueue('stopped');

		expect(total).toBe(4);
		expect(data).toHaveLength(4);
		expect(data.every((item) => item.monitoring?.isStopped === true)).toBe(true);
		expect(data.some((item) => item.monitoring?.isSlaOverdue === null)).toBe(true);
	});

	it('filtro overdue retorna apenas atrasos oficiais, independentes da parada', async () => {
		const { data, total } = await filteredQueue('overdue');

		expect(total).toBe(2);
		expect(data).toHaveLength(2);
		expect(data.every((item) => item.monitoring?.isSlaOverdue === true)).toBe(true);
		expect(data.some((item) => item.monitoring?.isStopped === true)).toBe(true);
		expect(data.some((item) => item.monitoring?.isStopped === false)).toBe(true);
	});

	it('filtro indeterminate retorna apenas itens sem resultado válido', async () => {
		const { data, total } = await filteredQueue('indeterminate');

		expect(total).toBe(3);
		expect(data).toHaveLength(3);
		expect(
			data.every(
				(item) =>
					item.monitoring?.slaState === 'indeterminate' && item.monitoring.isSlaOverdue === null
			)
		).toBe(true);
	});

	it('filtro de monitoramento combina com os demais filtros (AND)', async () => {
		const { data, total } = await listQueueRequestsMock({
			page: 1,
			pageSize: 50,
			monitoring: 'overdue',
			status: 'Solicitação enviada'
		});

		expect(total).toBe(1);
		expect(data[0].protocol).toBe('MAAT-2B6V-9HKS');
	});
});
