import { afterAll as after, test } from 'vitest';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import {
	hasSlaMonitoring,
	monitoringMetrics,
	parseMonitoring,
	slaLabel,
	slaStateLabel,
	slaVisualState,
	formatDuration
} from '../src/lib/utils/queue-monitoring.ts';

const server = await createServer({
	configFile: false,
	server: { middlewareMode: true, ws: false, hmr: false, watch: null },
	resolve: { alias: { $lib: import.meta.dirname + '/../src/lib' } },
	plugins: [
		svelte({ configFile: false }),
		{
			name: 'queue-test',
			resolveId(id) {
				if (id.startsWith('$app/') || id === '$env/dynamic/public') return '\0' + id;
			},
			load(id) {
				if (id.startsWith('\0$app/') || id === '\0$env/dynamic/public')
					return `
 export const page={data:{portalConfig:{statuses:[]}},url:new URL('http://localhost/fila'),route:{id:'/fila'}};
 export const navigating={},resolve=()=>'/fila', invalidateAll=()=>{},invalidate=()=>{},afterNavigate=()=>{},goto=()=>{};
 export const dev=false,browser=false,env={PUBLIC_API_URL:'http://localhost'};
 `;
			}
		}
	]
});
after(() => server.close());
const { render } = await server.ssrLoadModule('svelte/server');
const { default: Queue } = await server.ssrLoadModule('/src/routes/(admin)/fila/+page.svelte');
const { load: list } = await server.ssrLoadModule('/src/routes/(admin)/fila/+page.server.ts');
const { load: metrics } = await server.ssrLoadModule('/src/routes/(admin)/fila/+layout.server.ts');
const { canMonitorSlaQueue, has } = await server.ssrLoadModule(
	'/src/lib/services/access.service.ts'
);
const queueGrant = (custody = 'assigned') => [{ key: 'queue:read', custody }];
const user = (profileName = 'Analista', permissions = queueGrant()) => ({
	id: '1',
	name: 'Usuário Fictício',
	email: 'usuario@example.invalid',
	avatarUrl: null,
	profile: { id: '1', name: profileName, isRoot: profileName === 'Admin Root' },
	isRoot: profileName === 'Admin Root',
	mustChangePassword: false,
	permissions
});

test('acesso à fila e borda RF01 exigem queue:read custodial', () => {
	for (const custody of ['assigned', 'all'])
		assert.equal(canMonitorSlaQueue(user('Analista', queueGrant(custody))), true);

	for (const sample of [
		null,
		user('Solicitante', []),
		user('Analista', []),
		user('Analista', queueGrant('own'))
	])
		assert.equal(canMonitorSlaQueue(sample), false);

	// Impedimento registrado: o contrato atual não tem permissão específica do
	// monitoramento RF01. Administrador conserva a fila comum e a borda por
	// Permissão, mas o recorte de Perfil é aplicado somente pelo backend.
	const admin = user('Administrador', queueGrant('all'));
	assert.equal(has('queue:read', admin), true);
	assert.equal(canMonitorSlaQueue(admin), true);
});

test('filtros, paginação e atualização compartilhada da lista e das métricas', async () => {
	for (const value of ['stopped', 'indeterminate', 'overdue', 'invalid']) {
		const calls = [],
			deps = [];
		const event = {
			url: new URL('http://localhost/fila?page=2&search=MAAT&monitoring=' + value),
			locals: { user: user() },
			depends: (key) => deps.push(key),
			fetch: async (url) => {
				calls.push(new URL(url));
				return Response.json({ page: 2 });
			}
		};
		await list(event);
		await metrics(event);
		assert.deepEqual(deps, ['app:queue', 'app:queue-metrics']);
		assert.equal(calls[0].pathname, '/queue');
		assert.equal(calls[0].searchParams.get('page'), '2');
		assert.equal(calls[0].searchParams.get('search'), 'MAAT');
		assert.equal(calls[0].searchParams.get('monitoring'), value === 'invalid' ? null : value);
		assert.equal(calls[1].pathname, '/queue/metrics');
		assert.equal(calls[1].search, '');
	}
	assert.equal(parseMonitoring(null), undefined);
});

test('sem inferir atraso ou somar contadores', () => {
	assert.deepEqual(
		monitoringMetrics({
			overdueRequests: 10,
			totalRequests: 0,
			unassignedRequests: 0,
			inProgressRequests: 0
		}).map((i) => i.value),
		[10]
	);
	assert.deepEqual(
		monitoringMetrics({
			overdueRequests: 2,
			stoppedRequests: 4,
			slaOverdueRequests: 2,
			slaIndeterminateRequests: 0,
			slaUnavailableRequests: 0,
			totalRequests: 0,
			unassignedRequests: 0,
			inProgressRequests: 0
		}).map((i) => i.value),
		[4, 2, 0, 0]
	);
	assert.equal(slaLabel(false), 'No prazo');
	assert.equal(slaLabel(true), 'Atrasada');
	assert.equal(slaLabel(null), 'Prazo indeterminado');
	assert.equal(formatDuration(-1), '---');
	assert.equal(hasSlaMonitoring({ overdueRequests: 10 }), false);
	assert.equal(
		hasSlaMonitoring({
			overdueRequests: 10,
			stoppedRequests: 1,
			slaOverdueRequests: 0,
			slaIndeterminateRequests: 2
		}),
		true
	);
	assert.equal(slaStateLabel({ isSlaOverdue: false, slaClassification: 'no-limite' }), 'No limite');
	assert.equal(slaVisualState({ isSlaOverdue: false, slaClassification: 'no-limite' }), 'limit');
	assert.equal(slaVisualState({ isSlaOverdue: null }), 'unknown');
	assert.equal(slaVisualState({ isSlaOverdue: null, slaState: 'unavailable' }), 'unavailable');
});

const analystUser = user('Analista', queueGrant('assigned'));
const adminUser = user('Administrador', queueGrant('all'));

function queueHtml(monitoring, metrics = {}, result, filter = 'all', user = analystUser) {
	const request = {
		protocol: 'MAAT-8K3P-9X2M',
		createdAt: '2026-01-15T10:00:00Z',
		processName: 'Processo fictício',
		priority: 'Média',
		status: 'Em triagem',
		assignee: null,
		requesterName: 'Pessoa Fictícia',
		monitoring
	};
	const data = {
		user,
		portalConfig: { statuses: [] },
		metricsResult: {
			ok: true,
			data: {
				overdueRequests: 9,
				stoppedRequests: 0,
				slaOverdueRequests: 0,
				slaIndeterminateRequests: 0,
				slaUnavailableRequests: 0,
				...metrics
			}
		},
		page: 1,
		monitoring: filter,
		result: result ?? {
			ok: true,
			data: { pageSize: 5, totalPages: 1, total: 1, assignees: [], data: [request] }
		}
	};
	return render(Queue, { props: { data } }).body;
}

function monitoringSummary(html) {
	const summary = html.match(/<summary[^>]*>([\s\S]*?)<\/summary>/)?.[1];
	return summary
		?.replace(/<[^>]*>/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

for (const [slaState, isSlaOverdue, slaClassification, label] of [
	['valid', false, 'em-curso', 'No prazo'],
	['valid', true, 'violado', 'Atrasada'],
	['indeterminate', null, null, 'Prazo indeterminado'],
	['unavailable', null, null, 'Monitoramento indisponível'],
	['valid', false, 'no-limite', 'No limite'],
	['valid', false, 'cumprido', 'Prazo cumprido']
]) {
	for (const isStopped of [false, true]) {
		const expected = label + (isStopped ? ' · Parada' : '');
		test('monitoramento individual: ' + expected, () => {
			const html = queueHtml({
				slaState,
				isSlaOverdue,
				slaClassification,
				isStopped,
				entryOrder: 1,
				ageMilliseconds: 3600000,
				idleMilliseconds: 60000
			});
			assert.equal(monitoringSummary(html), expected);
			assert.doesNotMatch(html.replace(/<[^>]*>/g, ''), /\bSLA\b/);
		});
	}
}

test('fila apresenta parada e Prazo indeterminado com tempos recebidos', () => {
	const html = queueHtml(
		{
			isStopped: true,
			isSlaOverdue: null,
			requiresAttention: true,
			entryOrder: 7,
			ageMilliseconds: 3600000,
			idleMilliseconds: 60000
		},
		{}
	);
	for (const label of [
		'Atualizar fila',
		'Filtros',
		'Atrasadas',
		'Prazo indeterminado',
		'Parada',
		'Motivo da indeterminação',
		'Motivo não disponível.',
		'1 h',
		'1 min',
		'Ordem de entrada'
	])
		assert.ok(html.includes(label), label);
	assert.match(html, /Ordem de entrada[\s\S]{0,120}7/);
	assert.doesNotMatch(html, /Requer atenção/);
	assert.doesNotMatch(html, /No prazo/);
});
test('Visualizador recebe os indicadores RF01 sob custódia all', () => {
	const html = queueHtml(
		{
			isStopped: false,
			isSlaOverdue: true,
			requiresAttention: true,
			entryOrder: 2,
			ageMilliseconds: 3600000,
			idleMilliseconds: 60000
		},
		{},
		undefined,
		'all',
		user('Visualizador', queueGrant('all'))
	);

	assert.match(html, /Filtros/);
	assert.equal(monitoringSummary(html), 'Atrasada');
	assert.doesNotMatch(html, /Requer atenção/);
});

test('monitoramento do item permanece visível mesmo sem métricas RF01', () => {
	const html = queueHtml(
		{
			isStopped: true,
			isSlaOverdue: null,
			requiresAttention: true,
			entryOrder: 7,
			ageMilliseconds: 3600000,
			idleMilliseconds: 60000
		},
		{
			stoppedRequests: undefined,
			slaOverdueRequests: undefined,
			slaIndeterminateRequests: undefined,
			slaUnavailableRequests: undefined
		},
		undefined,
		'all',
		adminUser
	);

	assert.match(html, /Filtros/);
	assert.match(html, /Prazo indeterminado/);
});

test('coexistência de parada e atraso mantém os dois significados', () => {
	const html = queueHtml({
		isStopped: true,
		isSlaOverdue: true,
		slaClassification: 'violado',
		requiresAttention: true,
		entryOrder: 2,
		ageMilliseconds: 3600000,
		idleMilliseconds: 60000
	});

	assert.equal(monitoringSummary(html), 'Atrasada · Parada');
	assert.doesNotMatch(html, /Requer atenção/);
});

test('no-limite e múltiplos motivos são apresentados', () => {
	const html = queueHtml({
		isStopped: false,
		isSlaOverdue: null,
		slaClassification: 'no-limite',
		slaReasons: [
			{ code: 'politica-inaplicavel', label: 'Não há política de SLA aplicável a este ciclo.' },
			{
				code: 'configuracao-incompleta',
				label: 'Configuração de SLA incompleta para a etapa atual.'
			}
		],
		requiresAttention: false,
		entryOrder: 3,
		ageMilliseconds: 3600000,
		idleMilliseconds: 60000
	});

	assert.match(html, /No limite/);
	assert.match(html, /data-state="limit"/);
	assert.doesNotMatch(html, /data-state="overdue"/);
	assert.match(html, /Não há política de prazos aplicável/);
	assert.match(html, /Configuração de prazos incompleta/);
});

test('Administrador sem monitoramento no item não recebe indicadores RF01', () => {
	// A autorização é por queue:read; se o backend não devolver monitoramento
	// no item, a página preserva a fila comum sem inventar sinais.
	const html = queueHtml(
		undefined,
		{
			stoppedRequests: undefined,
			slaOverdueRequests: undefined,
			slaIndeterminateRequests: undefined,
			slaUnavailableRequests: undefined
		},
		undefined,
		'all',
		adminUser
	);

	assert.match(html, /MAAT-8K3P-9X2M/);
	for (const label of ['Prazo indeterminado', '· Parada', 'Requer atenção'])
		assert.doesNotMatch(html, new RegExp(label), label);
});

test('ausência de monitoramento, encerramento e erro de custódia', () => {
	assert.doesNotMatch(
		queueHtml(undefined, {
			stoppedRequests: undefined,
			slaOverdueRequests: undefined,
			slaIndeterminateRequests: undefined,
			slaUnavailableRequests: undefined
		}),
		/Filtrar por monitoramento|No prazo/
	);
	assert.match(queueHtml(null), /Monitoramento não aplicável/);
	const html = queueHtml(
		undefined,
		{},
		{ ok: false, error: { status: 403, message: 'Acesso negado' } }
	);
	assert.match(html, /Acesso negado/);
	assert.doesNotMatch(html, /Tentar novamente/);
});

test('filtro aplicado continua visível em página vazia', () => {
	const html = queueHtml(
		undefined,
		{},
		{ ok: true, data: { pageSize: 5, totalPages: 0, total: 0, assignees: [], data: [] } },
		'stopped'
	);
	assert.match(html, /Filtros/);
	assert.match(html, /Nenhuma solicitação encontrada/);
});
