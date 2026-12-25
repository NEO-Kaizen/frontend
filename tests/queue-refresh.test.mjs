import { afterAll as after, test } from 'vitest';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

const server = await createServer({
	configFile: false,
	server: { middlewareMode: true, ws: false, hmr: false, watch: null },
	plugins: [svelte({ configFile: false })]
});
after(() => server.close());

const { render } = await server.ssrLoadModule('svelte/server');
const { default: QueueRefresh } = await server.ssrLoadModule(
	'/src/lib/components/QueueRefresh.svelte'
);

function html(props) {
	return render(QueueRefresh, { props }).body;
}

test('estado ocioso mantém o rótulo original', () => {
	const body = html({});
	assert.match(body, /Atualizar fila/);
	assert.doesNotMatch(body, /Atualizar fila \|/);
	assert.doesNotMatch(body, /Fila atualizada/);
});

test('pendências aparecem no controle unificado', () => {
	const body = html({ pendingCount: 3, isProtected: true });
	assert.match(body, /Atualizar fila \| 3/);
	assert.match(body, /Atualização automática pausada durante a interação/);
});

test('erro de comunicação tem precedência sobre o rótulo de sincronizado', () => {
	const body = html({ lastSyncedAt: 1_700_000_000_000, error: 'Falha na conexão da fila.' });
	assert.match(body, /Atualização indisponível/);
	assert.doesNotMatch(body, /Fila atualizada/);
	assert.match(body, /Falha na conexão da fila\./);
});

test('aplicação e sincronização têm estados próprios', () => {
	assert.match(html({ isApplying: true }), /Atualizando…/);
	assert.match(html({ lastSyncedAt: 1_700_000_000_000 }), /Fila atualizada/);
	assert.doesNotMatch(
		html({ lastSyncedAt: 1_700_000_000_000, pendingCount: 1 }),
		/Fila atualizada/
	);
	const applyingWithPending = html({ isApplying: true, pendingCount: 3 });
	assert.match(applyingWithPending, /Atualizando…/);
	assert.doesNotMatch(applyingWithPending, /aria-label="Atualizar fila \(3 pendências\)"/);
});

test('nome acessível informa a quantidade de pendências com singular e plural', () => {
	assert.match(
		html({ pendingCount: 1 }),
		/<button[^>]*aria-label="Atualizar fila \(1 pendência\)"/
	);
	assert.match(
		html({ pendingCount: 3 }),
		/<button[^>]*aria-label="Atualizar fila \(3 pendências\)"/
	);
	assert.match(html({ pendingCount: 1 }), /Atualizar fila \| 1/);
	assert.match(html({ pendingCount: 3 }), /Atualizar fila \| 3/);
});

test('sem pendências, o botão mantém o nome acessível padrão', () => {
	assert.doesNotMatch(html({}), /aria-label=/);
	assert.match(html({}), /<button[^>]*>[\s\S]*?Atualizar fila/);
});
