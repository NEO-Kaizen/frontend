import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import {
	monitoringMetrics,
	parseMonitoring,
	slaLabel,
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
	for (const value of ['attention', 'stopped', 'indeterminate', 'overdue', 'invalid']) {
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
	assert.deepEqual(monitoringMetrics({ overdueRequests: 10 }), []);
	assert.deepEqual(
		monitoringMetrics({
			stoppedRequests: 4,
			slaOverdueRequests: 2,
			slaIndeterminateRequests: 0,
			attentionRequests: 5
		}).map((i) => i.value),
		[4, 2, 0, 5]
	);
	assert.equal(slaLabel(false), 'SLA sem atraso');
	assert.equal(slaLabel(true), 'SLA em atraso');
	assert.equal(formatDuration(-1), '—');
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
		metricsResult: { ok: true, data: { overdueRequests: 9, ...metrics } },
		page: 1,
		monitoring: filter,
		result: result ?? {
			ok: true,
			data: { pageSize: 5, totalPages: 1, total: 1, assignees: [], data: [request] }
		}
	};
	return render(Queue, { props: { data } }).body;
}
test('fila apresenta atenção, parada e SLA indeterminado com tempos recebidos', () => {
	const html = queueHtml(
		{
			isStopped: true,
			isSlaOverdue: null,
			requiresAttention: true,
			entryOrder: 7,
			ageMilliseconds: 3600000,
			idleMilliseconds: 60000
		},
		{ attentionRequests: 1 }
	);
	for (const label of [
		'Atualizar fila',
		'Filtrar por monitoramento',
		'Atrasados',
		'SLA indeterminado',
		'Parada',
		'Requer atenção',
		'1 h 0 min',
		'1 min',
		'Ordem de entrada: 7'
	])
		assert.ok(html.includes(label), label);
	assert.doesNotMatch(html, /SLA sem atraso/);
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
		{ attentionRequests: 1 },
		undefined,
		'all',
		user('Visualizador', queueGrant('all'))
	);

	for (const label of ['Filtrar por monitoramento', 'SLA em atraso', 'Requer atenção'])
		assert.match(html, new RegExp(label), label);
});

test('impedimento: Administrador com dados RF01 os exibiria sem permissão dedicada', () => {
	// Caracteriza a limitação do contrato: a borda não distingue o Perfil.
	const html = queueHtml(
		{
			isStopped: true,
			isSlaOverdue: null,
			requiresAttention: true,
			entryOrder: 7,
			ageMilliseconds: 3600000,
			idleMilliseconds: 60000
		},
		{ attentionRequests: 1 },
		undefined,
		'all',
		adminUser
	);

	assert.match(html, /Filtrar por monitoramento/);
	assert.match(html, /SLA indeterminado/);
});

test('Administrador com a resposta comum da fila não recebe indicadores RF01', () => {
	// O backend não devolve monitoramento ao Administrador; a página preserva
	// a fila comum. O recorte de Perfil não é reproduzido no frontend (impedimento).
	const html = queueHtml(undefined, {}, undefined, 'all', adminUser);

	assert.match(html, /MAAT-8K3P-9X2M/);
	for (const label of [
		'Filtrar por monitoramento',
		'SLA indeterminado',
		'Parada',
		'Requer atenção'
	])
		assert.doesNotMatch(html, new RegExp(label), label);
});

test('ausência de monitoramento, encerramento e erro de custódia', () => {
	assert.doesNotMatch(queueHtml(undefined), /Filtrar por monitoramento|SLA sem atraso/);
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
	assert.match(html, /Filtrar por monitoramento/);
	assert.match(html, /Nenhuma solicitação encontrada/);
});
