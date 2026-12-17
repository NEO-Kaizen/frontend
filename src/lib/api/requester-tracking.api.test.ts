import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrackingDetailsResponse } from '$lib/types/requester-tracking';

const client = vi.hoisted(() => ({ apiClient: vi.fn(), requesterIdentityHeaders: vi.fn() }));
vi.mock('./client', () => client);
vi.mock('$lib/mocks', () => ({ MOCK_DOMAINS: null }));

import { getSessionTracking as getSessionTrackingApi } from './requester-tracking.api';
import { getSessionTracking as getSessionTrackingService } from '$lib/services/requester-tracking.service';

const protocol = 'MAAT-RF27-TEST';
const response = {
	mode: 'authenticated',
	details: {
		protocol,
		status: 'Solicitação enviada',
		canEdit: true
	}
} as TrackingDetailsResponse;

describe('GET tracking autenticado — propagação de canEdit', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		client.apiClient.mockResolvedValue(response);
	});

	it('mapeia canEdit da resposta HTTP para o detalhe retornado pela API', async () => {
		const result = await getSessionTrackingApi(protocol);

		expect(result.mode).toBe('authenticated');
		if (result.mode !== 'authenticated') throw new Error('Esperava resposta autenticada.');
		expect(result.details.canEdit).toBe(true);
		expect(client.apiClient).toHaveBeenCalledWith(`/requests/${protocol}/tracking`, {}, undefined);
	});

	it('preserva canEdit até o resultado consumido pela página', async () => {
		const result = await getSessionTrackingService(protocol);

		expect(result).toMatchObject({
			ok: true,
			data: {
				mode: 'authenticated',
				details: { protocol, canEdit: true }
			}
		});
	});
});
