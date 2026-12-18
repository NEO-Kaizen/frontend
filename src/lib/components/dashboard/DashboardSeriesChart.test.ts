import { render, screen, within } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import DashboardSeriesChart from './DashboardSeriesChart.svelte';

// O canvas não renderiza no jsdom: o Chart.js é substituído por um dublê e o
// teste cobre a tabela alternativa lida por leitores de tela.
vi.mock('chart.js', () => ({
	registerables: [],
	Chart: class {
		static register() {}
		data = { labels: [], datasets: [] };
		options = {};
		update() {}
		destroy() {}
	}
}));

describe('DashboardSeriesChart', () => {
	it('expõe todas as séries em uma tabela acessível, com percentuais formatados', () => {
		render(DashboardSeriesChart, {
			labels: ['Automação', 'Melhoria de processo'],
			series: [
				{ label: 'Solicitações', values: [15, 10], color: '#000', type: 'bar' },
				{
					label: '% acumulado',
					values: [0.6, 1],
					color: '#111',
					type: 'line',
					axis: 'percent'
				}
			],
			textColor: '#222',
			gridColor: '#333',
			ariaLabel: 'Pareto por categoria'
		});

		const table = screen.getByRole('table', { name: 'Pareto por categoria' });
		const rows = within(table).getAllByRole('row');

		expect(
			within(rows[0])
				.getAllByRole('columnheader')
				.map((cell) => cell.textContent)
		).toEqual(['Categoria', 'Solicitações', '% acumulado']);
		expect(
			within(rows[1])
				.getAllByRole('cell')
				.map((cell) => cell.textContent)
		).toEqual(['15', '60%']);
		expect(within(rows[2]).getByRole('rowheader')).toHaveTextContent('Melhoria de processo');
	});
});
