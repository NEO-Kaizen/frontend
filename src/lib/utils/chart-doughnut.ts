import type { Chart, ChartType, LegendItem, Plugin } from 'chart.js';
import { formatCount, formatRate } from './dashboard-format';

// Valores sempre visíveis no gráfico de rosca: a legenda traz quantidade e
// percentual de cada fatia e o número é escrito dentro das fatias grandes o
// bastante para o texto caber (as pequenas ficam só na legenda).
export const MIN_SLICE_SHARE_FOR_LABEL = 0.06;

export function formatSliceLegend(label: string, value: number, total: number): string {
	const count = formatCount(value);
	return total > 0 ? `${label}: ${count} (${formatRate(value / total)})` : `${label}: ${count}`;
}

export function shouldLabelSlice(value: number, total: number): boolean {
	return total > 0 && value / total >= MIN_SLICE_SHARE_FOR_LABEL;
}

// Só o que as funções leem do gráfico: aceita qualquer `Chart<TType>`.
interface ChartDataView {
	data: { labels?: unknown[]; datasets: { data: unknown[]; backgroundColor?: unknown }[] };
	getDataVisibility(index: number): boolean;
}

function getValues(chart: ChartDataView): number[] {
	const data = chart.data.datasets[0]?.data ?? [];
	return data.map((value) => (typeof value === 'number' ? value : 0));
}

function sumValues(values: number[]): number {
	return values.reduce((total, value) => total + value, 0);
}

export function buildDoughnutLegendLabels(chart: ChartDataView, textColor: string): LegendItem[] {
	const values = getValues(chart);
	const total = sumValues(values);
	const colors = chart.data.datasets[0]?.backgroundColor;

	return (chart.data.labels ?? []).map((label, index) => {
		const color = Array.isArray(colors) ? String(colors[index]) : textColor;

		return {
			text: formatSliceLegend(String(label), values[index] ?? 0, total),
			fillStyle: color,
			strokeStyle: color,
			lineWidth: 1,
			fontColor: textColor,
			hidden: !chart.getDataVisibility(index),
			index
		};
	});
}

export function createDoughnutValuesPlugin<TType extends ChartType>(): Plugin<TType> {
	return {
		id: 'doughnutValues',
		afterDatasetsDraw(chart: Chart<TType>) {
			drawSliceValues(chart);
		}
	};
}

function drawSliceValues<TType extends ChartType>(chart: Chart<TType>) {
	const values = getValues(chart);
	const total = sumValues(values);
	const { ctx } = chart;
	const fontFamily = getComputedStyle(chart.canvas).fontFamily;

	ctx.save();
	ctx.font = `600 13px ${fontFamily}`;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.lineJoin = 'round';
	ctx.lineWidth = 3;
	// Contorno escuro + texto branco: legível sobre qualquer cor de fatia,
	// nos temas claro e escuro.
	ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
	ctx.fillStyle = '#ffffff';

	chart.getDatasetMeta(0).data.forEach((element, index) => {
		const value = values[index] ?? 0;
		if (!chart.getDataVisibility(index) || !shouldLabelSlice(value, total)) return;

		const { x, y } = element.tooltipPosition(true);
		if (x === null || y === null) return;

		const text = formatCount(value);
		ctx.strokeText(text, x, y);
		ctx.fillText(text, x, y);
	});

	ctx.restore();
}
