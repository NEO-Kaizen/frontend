import { afterAll as after, test } from 'vitest';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({
	configFile: false,
	server: { middlewareMode: true, ws: false, hmr: false, watch: null },
	resolve: { alias: { $lib: import.meta.dirname + '/../src/lib' } }
});
after(() => server.close());

const {
	acquireSlaQueueClient,
	createSlaQueueClient,
	parseSlaQueueMessage,
	resetSlaQueueClient,
	slaQueueWebSocketUrl
} = await server.ssrLoadModule('/src/lib/services/sla-queue.service.ts');
const { isInteractionProtected } = await server.ssrLoadModule(
	'/src/lib/utils/interaction-protection.ts'
);

const RECEIPT_A = 'a'.repeat(64);
const RECEIPT_B = 'b'.repeat(64);
const EMPTY = { janelas: 0, solicitacoesDistintas: 0, protocolos: [] };

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function createFakeTransport() {
	const listeners = {};
	const sent = [];
	let closed = false;

	return {
		sent,
		get closed() {
			return closed;
		},
		send(payload) {
			sent.push(JSON.parse(payload));
		},
		close() {
			closed = true;
		},
		onOpen(handler) {
			listeners.open = handler;
		},
		onMessage(handler) {
			listeners.message = handler;
		},
		onClose(handler) {
			listeners.close = handler;
		},
		onError(handler) {
			listeners.error = handler;
		},
		open() {
			listeners.open?.();
		},
		message(value) {
			listeners.message?.(typeof value === 'string' ? value : JSON.stringify(value));
		},
		closeFromServer(code = 1006) {
			closed = true;
			listeners.close?.({ code });
		},
		fail() {
			listeners.error?.();
		}
	};
}

function createScheduler() {
	const tasks = [];

	return {
		tasks,
		schedule(delay, run) {
			const task = { delay, run, cancelled: false };
			tasks.push(task);
			return () => {
				task.cancelled = true;
			};
		},
		runNext() {
			const task = tasks.find((candidate) => !candidate.cancelled);
			if (!task) throw new Error('Nenhuma reconexão agendada.');
			task.cancelled = true;
			task.run();
			return task;
		}
	};
}

function windowFrame(receipt, protocols, pending) {
	return {
		v: 1,
		tipo: 'janela',
		janelaId: receipt,
		inicio: 1_000,
		fim: 61_000,
		protocolos: protocols,
		solicitacoesDistintas: protocols.length,
		impacto: ['filtragem'],
		global: true,
		pendentes: pending
	};
}

function pending(protocols) {
	return {
		janelas: protocols.length === 0 ? 0 : 1,
		solicitacoesDistintas: protocols.length,
		protocolos: [...new Set(protocols)].sort()
	};
}

function setup(overrides = {}) {
	const transports = [];
	const scheduler = createScheduler();
	const applies = [];
	let protectedNow = false;
	let applyResult = true;

	const client = createSlaQueueClient({
		url: 'ws://api.test/ws/sla-queue',
		transportFactory: () => {
			const transport = createFakeTransport();
			transports.push(transport);
			return transport;
		},
		schedule: scheduler.schedule,
		now: () => 1_000,
		random: () => 0,
		canApply: () => !protectedNow,
		apply: async () => {
			applies.push(Date.now());
			return typeof applyResult === 'function' ? applyResult() : applyResult;
		},
		...overrides
	});

	return {
		client,
		transports,
		scheduler,
		applies,
		transport: () => transports.at(-1),
		setProtected(value) {
			protectedNow = value;
		},
		setApplyResult(value) {
			applyResult = value;
		}
	};
}

test('resolve a URL do WebSocket a partir da API HTTP', () => {
	assert.equal(slaQueueWebSocketUrl('http://localhost:3000'), 'ws://localhost:3000/ws/sla-queue');
	assert.equal(
		slaQueueWebSocketUrl('https://api.exemplo.test/'),
		'wss://api.exemplo.test/ws/sla-queue'
	);
	assert.throws(() => slaQueueWebSocketUrl(''));
	assert.throws(() => slaQueueWebSocketUrl('ftp://api.exemplo.test'));
});

test('valida os frames do servidor e ignora campos desconhecidos da v1', () => {
	assert.deepEqual(
		parseSlaQueueMessage(
			JSON.stringify({ v: 1, tipo: 'pronto', custodia: 'all', pendentes: EMPTY, extra: true })
		),
		{
			v: 1,
			tipo: 'pronto',
			custodia: 'all',
			pendentes: EMPTY
		}
	);
	assert.equal(
		parseSlaQueueMessage(JSON.stringify(windowFrame(RECEIPT_A, ['P1'], pending(['P1'])))).tipo,
		'janela'
	);
	for (const invalid of [
		'texto',
		{ v: 2, tipo: 'pronto', custodia: 'all', pendentes: EMPTY },
		{ v: 1, tipo: 'janela', janelaId: 'curto', protocolos: [], pendentes: EMPTY },
		{ v: 1, tipo: 'erro', codigo: 'desconhecido', mensagem: 'x' }
	]) {
		assert.equal(
			parseSlaQueueMessage(typeof invalid === 'string' ? invalid : JSON.stringify(invalid)),
			null
		);
	}
});

test('start é idempotente e dispose encerra o transporte', () => {
	const env = setup();
	env.client.start();
	env.client.start();

	assert.equal(env.transports.length, 1);
	env.transport().open();
	assert.equal(env.client.snapshot().status, 'open');

	env.client.dispose();
	assert.equal(env.transport().closed, true);
	assert.equal(env.client.snapshot().status, 'stopped');
});

test('a janela aplica uma vez e confirma somente depois do sucesso', async () => {
	const env = setup();
	env.client.start();
	env.transport().open();

	env.transport().message(windowFrame(RECEIPT_A, ['P1'], pending(['P1'])));
	await flush();

	assert.equal(env.applies.length, 1);
	assert.deepEqual(env.transport().sent, [{ v: 1, tipo: 'confirmacao', janelaId: RECEIPT_A }]);
	assert.equal(env.client.snapshot().pending.solicitacoesDistintas, 1);
});

test('janela de solicitação fora da página atual ainda atualiza a consulta', async () => {
	const env = setup();
	env.client.start();
	env.transport().open();

	env.transport().message(windowFrame(RECEIPT_A, ['FORA-DA-PAGINA'], pending(['FORA-DA-PAGINA'])));
	await flush();

	assert.equal(env.applies.length, 1);
	assert.deepEqual(env.client.snapshot().pending.protocolos, ['FORA-DA-PAGINA']);
	assert.deepEqual(env.transport().sent, [{ v: 1, tipo: 'confirmacao', janelaId: RECEIPT_A }]);
});

test('deduplica o mesmo recibo e conta protocolos distintos entre janelas', async () => {
	const env = setup();
	env.client.start();
	env.transport().open();

	env.transport().message(windowFrame(RECEIPT_A, ['P1'], pending(['P1'])));
	env.transport().message(windowFrame(RECEIPT_A, ['P1'], pending(['P1'])));
	await flush();
	assert.equal(env.applies.length, 1);
	assert.equal(env.transport().sent.length, 1);

	env.transport().message(windowFrame(RECEIPT_B, ['P1', 'P2'], pending(['P1', 'P2'])));
	await flush();
	assert.equal(env.applies.length, 2);
	assert.equal(env.client.snapshot().pending.solicitacoesDistintas, 2);
	assert.deepEqual(env.client.snapshot().pending.protocolos, ['P1', 'P2']);
});

test('protege a interação e aplica quando ela termina', async () => {
	const env = setup();
	env.client.start();
	env.transport().open();
	env.setProtected(true);

	env.transport().message(windowFrame(RECEIPT_A, ['P1'], pending(['P1'])));
	await flush();

	assert.equal(env.applies.length, 0);
	assert.equal(env.client.snapshot().isProtected, true);
	assert.equal(env.client.snapshot().hasPending, true);

	env.setProtected(false);
	env.client.evaluate();
	await flush();

	assert.equal(env.applies.length, 1);
	assert.equal(env.transport().sent.length, 1);
});

test('falha na releitura preserva a pendência e não confirma', async () => {
	const env = setup();
	env.client.start();
	env.transport().open();
	env.setApplyResult(false);

	env.transport().message(windowFrame(RECEIPT_A, ['P1'], pending(['P1'])));
	await flush();

	assert.equal(env.transport().sent.length, 0);
	assert.equal(env.client.snapshot().hasPending, true);
	assert.match(env.client.snapshot().error, /preservadas/);

	env.setApplyResult(true);
	env.client.evaluate();
	await flush();
	assert.equal(env.transport().sent.length, 1);
});

test('alteração concorrente durante a releitura não é confirmada junto', async () => {
	const resolvers = [];
	const env = setup({
		apply: () =>
			new Promise((resolve) => {
				resolvers.push(resolve);
			})
	});
	env.client.start();
	env.transport().open();

	env.transport().message(windowFrame(RECEIPT_A, ['P1'], pending(['P1'])));
	await flush();
	env.transport().message(windowFrame(RECEIPT_B, ['P2'], pending(['P1', 'P2'])));
	await flush();

	assert.equal(resolvers.length, 1);
	resolvers[0](true);
	await flush();
	assert.deepEqual(env.transport().sent, [{ v: 1, tipo: 'confirmacao', janelaId: RECEIPT_A }]);
	assert.equal(resolvers.length, 2);

	resolvers[1](true);
	await flush();
	assert.deepEqual(env.transport().sent.at(-1), { v: 1, tipo: 'confirmacao', janelaId: RECEIPT_B });
});

test('confirmação concorrente recebida durante a releitura continua exigindo atualização', async () => {
	const resolvers = [];
	const env = setup({
		apply: () =>
			new Promise((resolve) => {
				resolvers.push(resolve);
			})
	});
	env.client.start();
	env.transport().open();

	env.transport().message(windowFrame(RECEIPT_A, ['P1'], pending(['P1'])));
	await flush();
	env.transport().message(windowFrame(RECEIPT_B, ['P2'], pending(['P1', 'P2'])));
	await flush();
	env.transport().message({
		v: 1,
		tipo: 'confirmacao',
		janelaId: RECEIPT_B,
		efetivada: true,
		pendentes: pending(['P1'])
	});
	await flush();

	resolvers[0](true);
	await flush();

	assert.deepEqual(env.transport().sent, [{ v: 1, tipo: 'confirmacao', janelaId: RECEIPT_A }]);
	assert.equal(env.client.snapshot().pending.protocolos.includes('P2'), true);
	assert.equal(resolvers.length, 2);

	resolvers[1](true);
	await flush();
	assert.equal(resolvers.length, 2);
});

test('confirmação de outra aba sem aplicação local mantém a necessidade de releitura', async () => {
	const env = setup();
	env.client.start();
	env.transport().open();
	env.setProtected(true);

	env.transport().message(windowFrame(RECEIPT_A, ['P1'], pending(['P1'])));
	await flush();
	env.transport().message({
		v: 1,
		tipo: 'confirmacao',
		janelaId: RECEIPT_A,
		efetivada: true,
		pendentes: EMPTY
	});
	await flush();

	assert.equal(env.client.snapshot().pending.solicitacoesDistintas, 1);
	assert.equal(env.applies.length, 0);

	env.setProtected(false);
	env.client.evaluate();
	await flush();

	assert.equal(env.applies.length, 1);
	assert.equal(env.transport().sent.length, 0);
	assert.equal(env.client.snapshot().pending.solicitacoesDistintas, 0);
});

test('confirmação não efetivada não marca a janela como aplicada localmente', async () => {
	const env = setup();
	env.client.start();
	env.transport().open();
	env.setProtected(true);

	env.transport().message(windowFrame(RECEIPT_A, ['P1'], pending(['P1'])));
	await flush();
	env.transport().message({
		v: 1,
		tipo: 'confirmacao',
		janelaId: RECEIPT_A,
		efetivada: false,
		pendentes: pending(['P1'])
	});
	await flush();

	assert.equal(env.client.snapshot().pending.solicitacoesDistintas, 1);
	assert.equal(env.applies.length, 0);

	env.setProtected(false);
	env.client.evaluate();
	await flush();
	assert.equal(env.applies.length, 1);
});

test('estado reconcilia o resumo e remove protocolo sem custódia', async () => {
	const env = setup();
	env.client.start();
	env.transport().open();
	env.setProtected(true);

	env.transport().message(windowFrame(RECEIPT_A, ['P1', 'P2'], pending(['P1', 'P2'])));
	await flush();
	env.transport().message({ v: 1, tipo: 'estado', pendentes: pending(['P1']) });
	await flush();

	assert.deepEqual(env.client.snapshot().pending.protocolos, ['P1']);
});

test('reconecta com progressão e retoma pendências; 4401 encerra', async () => {
	const env = setup();
	env.client.start();
	env.transport().open();

	env.transport().closeFromServer(1006);
	assert.equal(env.client.snapshot().status, 'reconnecting');
	env.scheduler.runNext();

	assert.equal(env.transports.length, 2);
	env.transport().open();
	env.transport().message({ v: 1, tipo: 'pronto', custodia: 'assigned', pendentes: EMPTY });
	env.transport().message(windowFrame(RECEIPT_A, ['P1'], pending(['P1'])));
	await flush();
	assert.equal(env.transport().sent.length, 1);

	env.transport().closeFromServer(4401);
	assert.equal(env.client.snapshot().status, 'stopped');
	assert.match(env.client.snapshot().error, /Sessão encerrada/);
});

test('encerra em 4403 (acesso revogado) sem agendar reconexão', () => {
	const env = setup();
	env.client.start();
	env.transport().open();
	env.transport().closeFromServer(4403);

	assert.equal(env.client.snapshot().status, 'stopped');
	assert.match(env.client.snapshot().error, /Acesso à fila revogado/);
	assert.equal(
		env.scheduler.tasks.some((task) => !task.cancelled),
		false
	);
});

test('limita falhas persistentes sem abertura e retoma em evento legítimo', () => {
	const env = setup();
	env.client.start();

	for (let n = 0; n < 5; n += 1) {
		env.transport().closeFromServer(1006);
		if (n < 4) env.scheduler.runNext();
	}

	assert.equal(env.client.snapshot().status, 'stopped');
	assert.match(env.client.snapshot().error, /Não foi possível conectar/);
	assert.equal(
		env.scheduler.tasks.some((task) => !task.cancelled),
		false
	);

	const antes = env.transports.length;
	env.client.wake();
	assert.equal(env.transports.length, antes + 1);
	env.transport().open();
	assert.equal(env.client.snapshot().status, 'open');
});

test('interrupção transitória após abertura não conta para o limite', () => {
	const env = setup();
	env.client.start();
	env.transport().open();

	for (let n = 0; n < 7; n += 1) {
		env.transport().closeFromServer(1006);
		env.scheduler.runNext();
		env.transport().open();
	}

	assert.equal(env.client.snapshot().status, 'open');
});

test('compartilha uma única conexão entre consumidores', () => {
	resetSlaQueueClient();
	const transports = [];
	const options = {
		url: 'ws://api.test/ws/sla-queue',
		transportFactory: () => {
			const transport = createFakeTransport();
			transports.push(transport);
			return transport;
		},
		apply: async () => true,
		schedule: () => () => {}
	};

	const first = acquireSlaQueueClient(options);
	const second = acquireSlaQueueClient({ ...options, apply: async () => true });
	assert.equal(transports.length, 1);

	first.release();
	assert.equal(transports[0].closed, false);
	second.release();
	assert.equal(transports[0].closed, true);
});

test('restaura a releitura do consumidor anterior ao liberar o mais recente', async () => {
	resetSlaQueueClient();
	const transports = [];
	const applies = [];
	const base = {
		url: 'ws://api.test/ws/sla-queue',
		transportFactory: () => {
			const transport = createFakeTransport();
			transports.push(transport);
			return transport;
		},
		schedule: () => () => {},
		canApply: () => true
	};
	const first = acquireSlaQueueClient({
		...base,
		apply: async () => {
			applies.push('first');
			return true;
		}
	});
	const second = acquireSlaQueueClient({
		...base,
		apply: async () => {
			applies.push('second');
			return true;
		}
	});

	second.release();
	transports[0].open();
	transports[0].message(windowFrame(RECEIPT_A, ['P1'], pending(['P1'])));
	await flush();

	assert.deepEqual(applies, ['first']);
	first.release();
});

test('proteção estrutural distingue campo, diálogo e navegação', () => {
	const field = { matches: (selector) => selector.includes('input'), closest: () => null };
	const plain = { matches: () => false, closest: () => null };

	assert.equal(
		isInteractionProtected({
			activeElement: null,
			hasBlockingInteraction: false,
			isNavigating: false
		}),
		false
	);
	assert.equal(
		isInteractionProtected({
			activeElement: field,
			hasBlockingInteraction: false,
			isNavigating: false
		}),
		true
	);
	assert.equal(
		isInteractionProtected({
			activeElement: plain,
			hasBlockingInteraction: true,
			isNavigating: false
		}),
		true
	);
	assert.equal(
		isInteractionProtected({
			activeElement: plain,
			hasBlockingInteraction: false,
			isNavigating: true
		}),
		true
	);
	assert.equal(
		isInteractionProtected({
			activeElement: plain,
			hasBlockingInteraction: false,
			isNavigating: false
		}),
		false
	);
});
