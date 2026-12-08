import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '$lib/types/result';

const api = vi.hoisted(() => ({ updateRequesterRequest: vi.fn() }));
vi.mock('$lib/api/request.api', () => api);

import { updateRequesterRequest } from './request.service';

describe('updateRequesterRequest — respostas 422', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('preserva os erros associados aos campos', async () => {
		const fields = { 'operational.desiredDeadline': 'O prazo não pode estar no passado.' };
		api.updateRequesterRequest.mockRejectedValue(
			new ApiError(422, 'Verifique os campos informados.', 'VALIDATION_ERROR', fields)
		);

		const result = await updateRequesterRequest('MAAT-TEST-0001', {} as never);

		expect(result).toEqual({
			ok: false,
			error: {
				status: 422,
				code: 'VALIDATION_ERROR',
				fields,
				retryable: false,
				message: 'Verifique os campos informados.'
			}
		});
	});

	it('usa a mensagem de inelegibilidade somente para rf27_not_eligible', async () => {
		api.updateRequesterRequest.mockRejectedValue(
			new ApiError(422, 'Mensagem interna do servidor.', 'rf27_not_eligible')
		);

		const result = await updateRequesterRequest('MAAT-TEST-0001', {} as never);

		expect(result).toMatchObject({
			ok: false,
			error: {
				status: 422,
				code: 'rf27_not_eligible',
				message: 'Esta solicitação não pode mais ser editada'
			}
		});
	});
});
