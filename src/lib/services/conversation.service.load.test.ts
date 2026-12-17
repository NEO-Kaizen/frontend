import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '$lib/types/result';

const api = vi.hoisted(() => ({
	getConversation: vi.fn()
}));

vi.mock('$lib/api/conversation.api', () => ({
	getConversation: api.getConversation,
	markConversationRead: vi.fn(),
	updateConversationResponse: vi.fn(),
	createConversationMessage: vi.fn(),
	updateConversationMessage: vi.fn(),
	deleteConversationMessage: vi.fn(),
	downloadConversationAttachment: vi.fn()
}));

vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$env/dynamic/public', () => ({
	env: { PUBLIC_API_URL: 'http://localhost:3000' }
}));

import { loadConversation } from './conversation.service';

const PROTOCOL = 'MAAT-8K3P-9X2M';

describe('conversation.service — leitura', () => {
	beforeEach(() => {
		api.getConversation.mockReset();
	});

	it('traduz resposta fora do contrato em erro amigável, não em falha de conexão', async () => {
		api.getConversation.mockResolvedValue({ protocol: PROTOCOL });

		const result = await loadConversation(PROTOCOL);

		expect(result.ok).toBe(false);
		if (!result.ok) {
			expect(result.error.message).toContain('dados inválidos');
			expect(result.error.message).not.toContain('conectar ao servidor');
		}
	});

	it('mantém a mensagem amigável para erros HTTP', async () => {
		api.getConversation.mockRejectedValue(new ApiError(403, 'Forbidden'));

		const result = await loadConversation(PROTOCOL);

		expect(result.ok).toBe(false);
		if (!result.ok) {
			expect(result.error.message).toContain('não tem permissão');
		}
	});
});
