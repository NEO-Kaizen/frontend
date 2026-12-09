import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '$lib/types/result';

const api = vi.hoisted(() => ({ updateRequesterRequest: vi.fn() }));
vi.mock('$lib/api/request.api', () => api);

import { updateRequesterRequest } from './request.service';

describe('edição do solicitante — erros da API', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('preserva a mensagem 400 retornada pelo backend', async () => {
		api.updateRequesterRequest.mockRejectedValue(
			new ApiError(400, 'Máximo de 5 anexos por solicitação.')
		);

		const result = await updateRequesterRequest('MAAT-RF27-TEST', {} as never);

		expect(result).toMatchObject({
			ok: false,
			error: {
				status: 400,
				message: 'Máximo de 5 anexos por solicitação.'
			}
		});
	});

	it('reserva a mensagem RF27 para rf27_not_eligible', async () => {
		api.updateRequesterRequest.mockRejectedValue(
			new ApiError(422, 'Outro erro de validação.', 'VALIDATION_ERROR', {
				schedulePreferences: 'Horários duplicados não são permitidos.'
			})
		);

		const result = await updateRequesterRequest('MAAT-RF27-TEST', {} as never);

		expect(result).toMatchObject({
			ok: false,
			error: {
				status: 422,
				code: 'VALIDATION_ERROR',
				message: 'Outro erro de validação.',
				fields: { schedulePreferences: 'Horários duplicados não são permitidos.' }
			}
		});
	});

	it('traduz rf27_not_eligible para a mensagem de edição indisponível', async () => {
		api.updateRequesterRequest.mockRejectedValue(
			new ApiError(422, 'Mensagem genérica.', 'rf27_not_eligible')
		);

		const result = await updateRequesterRequest('MAAT-RF27-TEST', {} as never);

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
