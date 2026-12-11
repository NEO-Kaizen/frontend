<script lang="ts">
	import type { Chart, ChartConfiguration, ChartDataset, TooltipItem } from 'chart.js';
	import type { DashboardChartSeries } from '$lib/types/dashboard';
	import { formatCount, formatRate } from '$lib/utils/dashboard-format';

	// Gráfico com várias séries sobre os mesmos rótulos. Cada série pode ser
	// barra ou linha; séries `axis: 'percent'` usam o eixo secundário (0–100%).
	type SeriesChartType = 'bar' | 'line';

	interface Props {
		labels: string[];
		series: DashboardChartSeries[];
		textColor: string;
		gridColor: string;
		ariaLabel: string;
		// Cabeçalho da primeira coluna da tabela para leitores de tela.
		labelHeader?: string;
		height?: number;
	}

	let {
		labels,
		series,
		textColor,
		gridColor,
		ariaLabel,
		labelHeader = 'Categoria',
		height = 320
	}: Props = $props();

	// Instância do Chart.js (imperativa, não reativa). `isReady` sinaliza ao
	// efeito de sincronização que o gráfico já foi criado.
	let chart: Chart<SeriesChartType, number[], string> | undefined;
	let isReady = $state(false);

	const hasPercentAxis = $derived(series.some((item) => item.axis === 'percent'));

	function formatValue(value: number, axis: DashboardChartSeries['axis']): string {
		return axis === 'percent' ? formatRate(value) : formatCount(value);
	}

	function buildDatasets(): ChartDataset<SeriesChartType, number[]>[] {
		return series.map((item) => {
			const yAxisID = item.axis === 'percent' ? 'y1' : 'y';

			// `order` menor é desenhado por cima: linhas ficam à frente das barras.
			return item.type === 'line'
				? {
						type: 'line',
						label: item.label,
						data: item.values,
						backgroundColor: item.color,
						borderColor: item.color,
						borderWidth: 2,
						// Segmentos retos entre os pontos: leitura direta da série
						// temporal, sem curvas que sugiram valores intermediários.
						tension: 0,
						pointRadius: 3,
						// Não recorta pontos no limite do eixo (ex.: 100% do Pareto).
						clip: false,
						yAxisID,
						order: 0
					}
				: {
						type: 'bar',
						label: item.label,
						data: item.values,
						backgroundColor: item.color,
						borderColor: item.color,
						borderWidth: 1,
						yAxisID,
						order: 1
					};
		});
	}

	function buildScales() {
		const grid = { color: gridColor };

		return {
			x: { grid, ticks: { color: textColor } },
			y: { beginAtZero: true, grid, ticks: { color: textColor, precision: 0 } },
			...(hasPercentAxis && {
				y1: {
					position: 'right' as const,
					min: 0,
					max: 1,
					grid: { ...grid, drawOnChartArea: false },
					ticks: {
						color: textColor,
						callback: (value: string | number) => formatRate(Number(value))
					}
				}
			})
		};
	}

	function formatTooltipLabel(context: TooltipItem<SeriesChartType>): string {
		const item = series[context.datasetIndex];
		return `${context.dataset.label}: ${formatValue(Number(context.raw), item?.axis)}`;
	}

	function buildConfiguration(): ChartConfiguration<SeriesChartType, number[], string> {
		return {
			type: 'bar',
			data: { labels, datasets: buildDatasets() },
			options: {
				responsive: true,
				maintainAspectRatio: false,
				color: textColor,
				borderColor: gridColor,
				interaction: { mode: 'index', intersect: false },
				layout: { padding: { top: 8 } },
				plugins: {
					legend: { position: 'bottom', labels: { color: textColor } },
					tooltip: { callbacks: { label: formatTooltipLabel } }
				},
				scales: buildScales()
			}
		};
	}

	// Attachment: carrega o Chart.js sob demanda (somente no navegador) e
	// destrói o gráfico quando o canvas sai do DOM.
	function mountChart(canvas: HTMLCanvasElement) {
		let isDisposed = false;

		void import('chart.js').then(({ Chart, registerables }) => {
			if (isDisposed) return;
			Chart.register(...registerables);
			chart = new Chart(canvas, buildConfiguration());
			isReady = true;
		});

		return () => {
			isDisposed = true;
			chart?.destroy();
			chart = undefined;
			isReady = false;
		};
	}

	// Aplica rótulos, séries e cores atuais à instância já criada.
	function syncChart(instance: Chart<SeriesChartType, number[], string>) {
		instance.data.labels = labels;
		instance.data.datasets = buildDatasets();
		instance.options.color = textColor;
		instance.options.borderColor = gridColor;
		instance.options.scales = buildScales();

		const legend = instance.options.plugins?.legend;
		if (legend?.labels) legend.labels.color = textColor;

		instance.update();
	}

	$effect(() => {
		if (isReady && chart) syncChart(chart);
	});
</script>

<div class="chart-container" style:height={`${height}px`}>
	<canvas aria-hidden="true" {@attach mountChart}></canvas>
</div>

<table class="sr-only">
	<caption>{ariaLabel}</caption>
	<thead>
		<tr>
			<th scope="col">{labelHeader}</th>
			{#each series as item (item.label)}
				<th scope="col">{item.label}</th>
			{/each}
		</tr>
	</thead>
	<tbody>
		{#each labels as label, index (index)}
			<tr>
				<th scope="row">{label}</th>
				{#each series as item (item.label)}
					<td>{formatValue(item.values[index] ?? 0, item.axis)}</td>
				{/each}
			</tr>
		{/each}
	</tbody>
</table>

<style>
	.chart-container {
		position: relative;
		width: 100%;
		min-height: 280px;
	}
</style>
