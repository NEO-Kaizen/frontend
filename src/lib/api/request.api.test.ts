import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UpdateRequesterRequestPayload } from '$lib/types/request';

const client = vi.hoisted(() => ({ apiClient: vi.fn() }));
vi.mock('./client', () => client);
vi.mock('$lib/mocks', () => ({ MOCK_DOMAINS: null }));

import { updateRequesterRequest } from './request.api';

const payload = {
	requester: { area: 'Operações', manager: 'Carlos Mendes' },
	demand: {
		title: 'Automatizar processo',
		processName: 'Fechamento mensal',
		requestType: 'Automação',
		category: 'Automação',
		description: 'Descrição.',
		problem: 'Problema.',
		justification: 'Justificativa.',
		expectedResult: 'Resultado.'
	},
	operational: {}
} as UpdateRequesterRequestPayload;

describe('PATCH requester — transporte', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		client.apiClient.mockResolvedValue({ protocol: 'MAAT-RF27-TEST', updated: true });
	});

	it('envia JSON quando não há arquivos novos', async () => {
		const fetchImpl = vi.fn();

		await updateRequesterRequest('MAAT-RF27-TEST', payload, fetchImpl);

		expect(client.apiClient).toHaveBeenCalledWith(
			'/requests/MAAT-RF27-TEST',
			{ method: 'PATCH', body: JSON.stringify(payload) },
			fetchImpl
		);
	});

	it('envia JSON também quando há apenas remoção de anexos', async () => {
		const fetchImpl = vi.fn();
		const removalPayload = {
			...payload,
			removeAttachmentIds: ['9b2c1d8e-7f6a-4c5b-8a90-123456789abc']
		};

		await updateRequesterRequest('MAAT-RF27-TEST', removalPayload, fetchImpl);

		expect(client.apiClient).toHaveBeenCalledWith(
			'/requests/MAAT-RF27-TEST',
			{ method: 'PATCH', body: JSON.stringify(removalPayload) },
			fetchImpl
		);
	});

	it('envia payload e arquivos em multipart sem definir Content-Type', async () => {
		const fetchImpl = vi.fn();
		const first = new File(['um'], 'um.pdf', { type: 'application/pdf' });
		const second = new File(['dois'], 'dois.png', { type: 'image/png' });

		await updateRequesterRequest('MAAT-RF27-TEST', payload, fetchImpl, [first, second]);

		const [, options] = client.apiClient.mock.calls[0];
		expect(options.method).toBe('PATCH');
		expect(options.body).toBeInstanceOf(FormData);
		expect(options.body.get('payload')).toBe(JSON.stringify(payload));
		expect(options.body.getAll('attachments')).toEqual([first, second]);
		expect(options.headers).toBeUndefined();
		expect(client.apiClient).toHaveBeenLastCalledWith(
			'/requests/MAAT-RF27-TEST',
			options,
			fetchImpl
		);
	});
});
