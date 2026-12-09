import { getMeMock } from './auth.mock';
import { ApiError } from '$lib/types/result';
import {
	CONVERSATION_MAX_MESSAGE_LENGTH,
	CONVERSATION_MAX_REFERENCES,
	type ConversationAttachment,
	type ConversationAuthor,
	type ConversationMessage,
	type ConversationReadResponse,
	type ConversationReceipt,
	type ConversationReference,
	type ConversationReferenceRequest,
	type ConversationResponse,
	type ConversationState,
	type ConversationStateResponse,
	type ConversationUnread,
	type CreateConversationMessageRequest,
	type UpdateConversationMessageRequest
} from '$lib/types/conversation';
import type { RequesterIdentity } from '$lib/types/requester-tracking';
import { CONVERSATION_MAX_ATTACHMENTS } from '$lib/constants/conversation-files';

export interface GetConversationMockOptions {
	identity?: RequesterIdentity | null;
	cursor?: string | null;
	after?: string | null;
	limit?: number;
}

interface ConversationFixture {
	protocol: string;
	state: ConversationState;
	messages: ConversationMessage[];
	catalog: ConversationReference[];
	unread: ConversationUnread;
	receipts: ConversationReceipt[];
	nextMessageId: number;
	nextAttachmentId: number;
}

const SEEDED_PROTOCOL = 'MAAT-8K3P-9X2M';
const AWAITING_PROTOCOL = 'MAAT-2R7Q-4M1C';
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

const SYSTEM_AUTHOR: ConversationAuthor = {
	id: '0',
	name: 'Sistema',
	avatarUrl: null,
	kind: 'system'
};

const RESPONSIBLE_AUTHOR: ConversationAuthor = {
	id: '2',
	name: 'Roberta Analista',
	avatarUrl: null,
	kind: 'responsible'
};

const REQUESTER_AUTHOR: ConversationAuthor = {
	id: '4',
	name: 'Fabio Solicitante',
	avatarUrl: null,
	kind: 'requester'
};

const ANONYMOUS_AUTHOR: ConversationAuthor = {
	id: 'anonymous',
	name: 'Solicitante',
	avatarUrl: null,
	kind: 'requester'
};

let fixtures = new Map<string, ConversationFixture>();

async function authorFor(identity?: RequesterIdentity | null): Promise<ConversationAuthor> {
	if (identity) return { ...ANONYMOUS_AUTHOR, name: identity.name };

	try {
		const user = await getMeMock();
		const canWrite = user.permissions.some((permission) => permission.key === 'conversation:write');

		return {
			id: user.id,
			name: user.name,
			avatarUrl: user.avatarUrl,
			kind: canWrite ? 'responsible' : 'requester'
		};
	} catch {
		return RESPONSIBLE_AUTHOR;
	}
}

function emptyUnread(): ConversationUnread {
	return { count: 0, hasUnread: false, lastUnreadAt: null };
}

function initialCatalog(protocol: string, status: string): ConversationReference[] {
	return [
		{
			type: 'field',
			targetId: 'request.protocol',
			name: 'Protocolo',
			value: protocol,
			available: true,
			downloadUrl: null
		},
		{
			type: 'field',
			targetId: 'request.status',
			name: 'Status',
			value: status,
			available: true,
			downloadUrl: null
		},
		{
			type: 'field',
			targetId: 'demand.category',
			name: 'Categoria',
			value: 'Automação',
			available: true,
			downloadUrl: null
		}
	];
}

function message(
	id: number,
	author: ConversationAuthor,
	content: string,
	createdAt: string
): ConversationMessage {
	return {
		id: String(id),
		content,
		author,
		createdAt,
		editedAt: null,
		deletedAt: null,
		deletedBy: null,
		attachments: [],
		references: []
	};
}

function buildFixture(protocol: string): ConversationFixture {
	if (protocol === SEEDED_PROTOCOL) {
		return {
			protocol,
			state: { responseLocked: true, awaitingResponsible: false, isTerminal: false },
			messages: [
				message(
					1,
					RESPONSIBLE_AUTHOR,
					'Recebemos sua solicitação e vamos acompanhar o andamento por aqui. Use este espaço para complementar as informações.',
					'2026-12-04T10:00:00.000Z'
				),
				message(
					2,
					REQUESTER_AUTHOR,
					'Obrigado! Vou aguardar o contato e complemento os dados se necessário.',
					'2026-12-04T10:05:00.000Z'
				)
			],
			catalog: initialCatalog(protocol, 'Mapeamento agendado'),
			unread: {
				count: 1,
				hasUnread: true,
				lastUnreadAt: '2026-12-04T10:05:00.000Z'
			},
			receipts: [],
			nextMessageId: 3,
			nextAttachmentId: 1
		};
	}

	if (protocol === AWAITING_PROTOCOL) {
		return {
			protocol,
			state: { responseLocked: true, awaitingResponsible: true, isTerminal: false },
			messages: [],
			catalog: initialCatalog(protocol, 'Solicitação enviada'),
			unread: emptyUnread(),
			receipts: [],
			nextMessageId: 1,
			nextAttachmentId: 1
		};
	}

	return {
		protocol,
		state: { responseLocked: true, awaitingResponsible: false, isTerminal: false },
		messages: [],
		catalog: initialCatalog(protocol, 'Solicitação enviada'),
		unread: emptyUnread(),
		receipts: [],
		nextMessageId: 1,
		nextAttachmentId: 1
	};
}

function fixtureFor(protocol: string): ConversationFixture {
	let fixture = fixtures.get(protocol);

	if (!fixture) {
		fixture = buildFixture(protocol);
		fixtures.set(protocol, fixture);
	}

	return fixture;
}

function sortedMessages(fixture: ConversationFixture): ConversationMessage[] {
	return [...fixture.messages].sort((left, right) => {
		const leftId = Number(left.id);
		const rightId = Number(right.id);

		if (Number.isFinite(leftId) && Number.isFinite(rightId) && leftId !== rightId) {
			return leftId - rightId;
		}

		return left.createdAt.localeCompare(right.createdAt);
	});
}

function numericCursor(value: string, field: string): number {
	const parsed = Number(value);

	if (!Number.isInteger(parsed) || parsed <= 0) {
		throw new ApiError(400, `O ${field} da Conversa é inválido.`);
	}

	return parsed;
}

function pageFor(
	fixture: ConversationFixture,
	options: GetConversationMockOptions
): ConversationResponse {
	const all = sortedMessages(fixture);
	const requestedLimit = options.limit ?? DEFAULT_LIMIT;
	const limit = Math.min(Math.max(requestedLimit, 1), MAX_LIMIT);
	let items: ConversationMessage[];
	let nextCursor: string | null = null;

	if (options.after) {
		const after = numericCursor(options.after, 'cursor de polling');
		items = all.filter((item) => Number(item.id) > after).slice(0, limit);
	} else if (options.cursor) {
		const cursor = numericCursor(options.cursor, 'cursor');
		const older = all.filter((item) => Number(item.id) < cursor);
		items = older.slice(-limit);

		if (older.length > items.length && items.length > 0) {
			nextCursor = items[0]?.id ?? null;
		}
	} else {
		items = all.slice(-limit);

		if (all.length > items.length && items.length > 0) {
			nextCursor = items[0]?.id ?? null;
		}
	}

	return {
		protocol: fixture.protocol,
		state: fixture.state,
		items,
		referenceCatalog: fixture.catalog,
		unread: fixture.unread,
		receipts: fixture.receipts.filter((receipt) =>
			items.some((item) => item.id === receipt.messageId)
		),
		nextCursor,
		pollCursor: all.at(-1)?.id ?? null
	};
}

function findMessage(fixture: ConversationFixture, messageId: string): ConversationMessage {
	const found = fixture.messages.find((item) => item.id === messageId);

	if (!found) throw new ApiError(404, 'Mensagem da Conversa não encontrada.');

	return found;
}

function resolveReferences(
	fixture: ConversationFixture,
	references: readonly ConversationReferenceRequest[]
): ConversationReference[] {
	return references.map((request) => {
		const found = fixture.catalog.find(
			(item) => item.type === request.type && item.targetId === request.targetId
		);

		if (!found) throw new ApiError(400, 'A Referência da Mensagem é inválida.');

		return found;
	});
}

function attachmentsFromFiles(
	fixture: ConversationFixture,
	protocol: string,
	files: readonly File[]
): ConversationAttachment[] {
	return files.map((file) => {
		const id = `mock-attachment-${fixture.nextAttachmentId++}`;

		return {
			id,
			fileName: file.name,
			mimeType: file.type || 'application/octet-stream',
			sizeBytes: file.size,
			origin: 'conversation',
			canDownload: true,
			downloadUrl: `/requests/${encodeURIComponent(protocol)}/conversation/attachments/${id}`
		};
	});
}

export function __resetConversationMocks(): void {
	fixtures = new Map<string, ConversationFixture>();
}

export async function getConversationMock(
	protocol: string,
	options: GetConversationMockOptions = {}
): Promise<ConversationResponse> {
	return pageFor(fixtureFor(protocol), options);
}

export async function markConversationReadMock(
	protocol: string,
	lastMessageId: string
): Promise<ConversationReadResponse> {
	const fixture = fixtureFor(protocol);
	numericCursor(lastMessageId, 'último identificador de Mensagem');
	fixture.unread = emptyUnread();

	return { unread: fixture.unread };
}

export async function updateConversationResponseMock(
	protocol: string,
	unlocked: boolean
): Promise<ConversationStateResponse> {
	const fixture = fixtureFor(protocol);
	fixture.state = { ...fixture.state, responseLocked: !unlocked };
	fixture.messages.push(
		message(
			fixture.nextMessageId++,
			SYSTEM_AUTHOR,
			unlocked ? 'Resposta liberada' : 'Resposta bloqueada',
			new Date().toISOString()
		)
	);

	return { protocol, state: fixture.state };
}

export async function createConversationMessageMock(
	protocol: string,
	payload: CreateConversationMessageRequest,
	identity?: RequesterIdentity | null,
	attachments: readonly File[] = []
): Promise<ConversationMessage> {
	const fixture = fixtureFor(protocol);
	const content = payload.content?.trim() ?? '';
	const references = payload.references ?? [];

	if (content.length > CONVERSATION_MAX_MESSAGE_LENGTH) {
		throw new ApiError(
			400,
			`A Mensagem deve ter no máximo ${CONVERSATION_MAX_MESSAGE_LENGTH} caracteres.`
		);
	}
	if (content.length === 0 && attachments.length === 0) {
		throw new ApiError(400, 'Escreva uma Mensagem ou anexe ao menos um arquivo.');
	}
	if (references.length > CONVERSATION_MAX_REFERENCES) {
		throw new ApiError(400, `Use no máximo ${CONVERSATION_MAX_REFERENCES} Referências.`);
	}
	if (attachments.length > CONVERSATION_MAX_ATTACHMENTS) {
		throw new ApiError(400, `Envie no máximo ${CONVERSATION_MAX_ATTACHMENTS} anexos.`);
	}

	const author = await authorFor(identity);
	const created: ConversationMessage = {
		id: String(fixture.nextMessageId++),
		content,
		author,
		createdAt: new Date().toISOString(),
		editedAt: null,
		deletedAt: null,
		deletedBy: null,
		attachments: attachmentsFromFiles(fixture, protocol, attachments),
		references: resolveReferences(fixture, references)
	};

	fixture.messages.push(created);

	return created;
}

export async function updateConversationMessageMock(
	protocol: string,
	messageId: string,
	payload: UpdateConversationMessageRequest,
	attachments: readonly File[] = []
): Promise<ConversationMessage> {
	const fixture = fixtureFor(protocol);
	const target = findMessage(fixture, messageId);

	if (target.author.kind === 'system' || target.deletedAt) {
		throw new ApiError(409, 'Esta Mensagem não pode ser editada.');
	}

	const removeIds = new Set(payload.removeAttachmentIds ?? []);
	const remainingAttachments = target.attachments.filter(
		(attachment) => !removeIds.has(attachment.id)
	);
	const nextAttachments = [
		...remainingAttachments,
		...attachmentsFromFiles(fixture, protocol, attachments)
	];
	const content = payload.content !== undefined ? payload.content.trim() : (target.content ?? '');

	if (content.length === 0 && nextAttachments.length === 0) {
		throw new ApiError(400, 'A Mensagem não pode ficar vazia.');
	}

	if (payload.content !== undefined) target.content = content;
	if (payload.references !== undefined)
		target.references = resolveReferences(fixture, payload.references);
	target.attachments = nextAttachments;
	target.editedAt = new Date().toISOString();

	return target;
}

export async function deleteConversationMessageMock(
	protocol: string,
	messageId: string
): Promise<ConversationMessage> {
	const fixture = fixtureFor(protocol);
	const target = findMessage(fixture, messageId);

	if (target.author.kind === 'system' || target.deletedAt) {
		throw new ApiError(409, 'Esta Mensagem não pode ser removida.');
	}

	target.content = null;
	target.attachments = [];
	target.references = [];
	target.deletedAt = new Date().toISOString();
	target.deletedBy = RESPONSIBLE_AUTHOR;

	return target;
}

export async function downloadConversationAttachmentMock(
	protocol: string,
	downloadUrl: string,
	identity?: RequesterIdentity | null
): Promise<Response> {
	const fixture = fixtureFor(protocol);
	const attachmentId = decodeURIComponent(downloadUrl.split('/').pop() ?? '');
	const attachment = fixture.messages
		.flatMap((item) => item.attachments)
		.find((item) => item.id === attachmentId);
	const fileName = attachment?.fileName ?? 'anexo-mock.txt';
	const requester = identity?.name ?? 'participante';
	const body = `Conteúdo fictício do anexo ${fileName} para ${requester}.`;

	return new Response(new Blob([body], { type: attachment?.mimeType ?? 'text/plain' }), {
		status: 200,
		headers: {
			'Content-Disposition': `attachment; filename="${fileName}"`
		}
	});
}
