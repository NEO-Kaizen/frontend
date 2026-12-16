import { browser } from '$app/environment';
import { env } from '$env/dynamic/public';
import {
	parseConversationServerEvent,
	type ConversationServerEvent
} from '$lib/types/conversation-ws';

const WS_PATH = '/ws/conversation';
const BASE_RECONNECT_MS = 1000;
const MAX_RECONNECT_MS = 30_000;

export function buildConversationWebSocketUrl(): string {
	const baseUrl = env.PUBLIC_API_URL?.replace(/\/$/, '');

	if (!baseUrl) {
		throw new Error('PUBLIC_API_URL não está definida no ambiente.');
	}

	const url = new URL(baseUrl);
	url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
	url.pathname = `${url.pathname.replace(/\/$/, '')}${WS_PATH}`;
	url.search = '';
	url.hash = '';

	return url.toString();
}

export interface ConversationStreamOptions {
	protocol: string;
	onEvent: (event: ConversationServerEvent) => void;
	onOpen?: () => void;
	onError?: () => void;
	onClose?: (code: number) => void;
}

export interface ConversationStreamHandle {
	sendTyping: () => void;
	close: () => void;
	isOpen: () => boolean;
}

export function createConversationStream(
	options: ConversationStreamOptions
): ConversationStreamHandle {
	let socket: WebSocket | null = null;
	let reconnectTimer: number | null = null;
	let reconnectAttempts = 0;
	let closed = false;
	let stopReconnect = false;

	function send(payload: unknown): void {
		if (!socket || socket.readyState !== WebSocket.OPEN) return;
		socket.send(JSON.stringify(payload));
	}

	function scheduleReconnect(): void {
		if (closed || stopReconnect || reconnectTimer !== null) return;

		const delay = Math.min(BASE_RECONNECT_MS * 2 ** reconnectAttempts, MAX_RECONNECT_MS);
		reconnectAttempts += 1;
		reconnectTimer = window.setTimeout(() => {
			reconnectTimer = null;
			connect();
		}, delay);
	}

	function connect(): void {
		if (!browser || closed || socket !== null) return;

		const ws = new WebSocket(buildConversationWebSocketUrl());
		socket = ws;

		ws.onopen = () => {
			reconnectAttempts = 0;
			send({ type: 'subscribe', protocol: options.protocol });
			options.onOpen?.();
		};

		ws.onmessage = (message) => {
			const event = parseConversationServerEvent(String(message.data));

			if (!event) return;

			if (event.type === 'error' && event.code === 'session_revoked') {
				stopReconnect = true;
			}

			options.onEvent(event);
		};

		ws.onerror = () => {
			options.onError?.();
		};

		ws.onclose = (event) => {
			socket = null;
			options.onClose?.(event.code);
			scheduleReconnect();
		};
	}

	connect();

	return {
		sendTyping(): void {
			send({ type: 'typing', protocol: options.protocol });
		},
		close(): void {
			closed = true;
			stopReconnect = true;
			if (reconnectTimer !== null) {
				window.clearTimeout(reconnectTimer);
				reconnectTimer = null;
			}
			socket?.close(1000, 'cliente encerrou');
			socket = null;
		},
		isOpen(): boolean {
			return socket?.readyState === WebSocket.OPEN;
		}
	};
}
