import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '$lib/types/result';
import { createEmptyTriageAssessment } from '$lib/types/triage';

const api = vi.hoisted(() => ({
	createTriage: vi.fn(),
	getTriage: vi.fn()
}));

vi.mock('$lib/api/triage.api', () => api);

import { createTriage } from '$lib/services/triage.service';

const PROTOCOL = 'MAAT-TEST-0001';
const payload = createEmptyTriageAssessment();

describe('createTriage (service) — RF29', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('propaga code e mensagem do 409 request_triage_conflict', async () => {
		api.createTriage.mockRejectedValue(
			new ApiError(
				409,
				'Conclua a priorização antes de finalizar a triagem.',
				'request_triage_conflict'
			)
		);

		const result = await createTriage(PROTOCOL, payload);

		expect(result.ok).toBe(false);
		if (!result.ok) {
			expect(result.error).toMatchObject({
				status: 409,
				code: 'request_triage_conflict',
				message: 'Conclua a priorização antes de finalizar a triagem.'
			});
		}
	});

	it('propaga fields do 422 fields.exitStatus', async () => {
		api.createTriage.mockRejectedValue(
			new ApiError(422, 'Validação falhou', 'validation_error', {
				exitStatus: 'Solicitação não aderente ao escopo não pode ter saída Elegível.'
			})
		);

		const result = await createTriage(PROTOCOL, payload);

		expect(result.ok).toBe(false);
		if (!result.ok) {
			expect(result.error.status).toBe(422);
			expect(result.error.fields?.['exitStatus']).toBe(
				'Solicitação não aderente ao escopo não pode ter saída Elegível.'
			);
		}
	});

	it('mantém mensagens amigáveis de 403/404 propagando o code', async () => {
		api.createTriage.mockRejectedValue(new ApiError(403, 'Negado.', 'forbidden'));

		const result = await createTriage(PROTOCOL, payload);

		expect(result.ok).toBe(false);
		if (!result.ok) {
			expect(result.error).toMatchObject({
				status: 403,
				code: 'forbidden',
				message: 'Você não tem permissão para realizar a triagem.'
			});
		}
	});
});
