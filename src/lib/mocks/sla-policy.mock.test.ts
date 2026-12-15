import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/public', () => ({ env: { PUBLIC_API_URL: 'http://localhost:3000' } }));

import { loadSlaPolicyStrict } from '$lib/config/sla-policy.service';
import { DEFAULT_SLA_POLICY_VIEW } from '$lib/config/sla-policy.defaults';
import {
	__resetSlaPolicyMock,
	activateSlaPolicyVersionMock,
	createSlaPolicyVersionMock,
	fetchSlaPolicyMock,
	listSlaPolicyVersionsMock
} from './sla-policy.mock';
import type { CreateSlaPolicyVersionRequest } from '$lib/types/sla-policy';

function draftPayload(): CreateSlaPolicyVersionRequest {
	return {
		justification: 'Versão de teste',
		stages: [],
		targets: [],
		development: structuredClone(DEFAULT_SLA_POLICY_VIEW.development),
		calendar: structuredClone(DEFAULT_SLA_POLICY_VIEW.calendar),
		consumptionTriggers: []
	};
}

describe('sla-policy.mock', () => {
	beforeEach(() => {
		__resetSlaPolicyMock();
	});

	it('a versão de fábrica é aceita pela leitura rigorosa', async () => {
		const result = await loadSlaPolicyStrict();

		expect(result.ok).toBe(true);
		if (result.ok) {
			expect(result.data.status).toBe('active');
			expect(result.data.matrix.assignment.triage.critical).toBe(4);
			expect(result.data.matrix.assignment.mapping.critical).toBe(4);
		}
	});

	it('gera as oito metas de distribuição exigidas pelo contrato', async () => {
		const active = await fetchSlaPolicyMock();
		const targets = active.targets.filter((target) => target.stageKey === 'assignment');

		expect(targets).toHaveLength(8);
		expect(targets.filter((target) => target.context === 'assignment_triage')).toHaveLength(4);
		expect(targets.filter((target) => target.context === 'assignment_mapping')).toHaveLength(4);
	});

	it('lista as versões mais recentes primeiro, incluindo rascunhos', async () => {
		await createSlaPolicyVersionMock(draftPayload());

		const firstPage = await listSlaPolicyVersionsMock({ page: 1, pageSize: 20 });

		expect(firstPage.data.map((version) => version.versionNumber)).toEqual([2, 1]);
		expect(firstPage.data[0].state).toBe('draft');
	});

	it('ativa um rascunho e substitui a versão vigente', async () => {
		await createSlaPolicyVersionMock(draftPayload());

		const activated = await activateSlaPolicyVersionMock('2');
		expect(activated.state).toBe('active');

		const firstPage = await listSlaPolicyVersionsMock({ page: 1, pageSize: 20 });
		expect(firstPage.data.map((version) => version.state)).toEqual(['active', 'superseded']);
	});

	it('reativa uma versão substituída e rejeita a já vigente', async () => {
		await createSlaPolicyVersionMock(draftPayload());
		await activateSlaPolicyVersionMock('2');

		const reactivated = await activateSlaPolicyVersionMock('1', 'Motivo da reativação');
		expect(reactivated.state).toBe('active');
		expect(reactivated.versionNumber).toBe(1);

		const firstPage = await listSlaPolicyVersionsMock({ page: 1, pageSize: 20 });
		// Lista ordenada por criação (mais recente primeiro): v2 substituída, v1 vigente.
		expect(firstPage.data.map((version) => [version.versionNumber, version.state])).toEqual([
			[2, 'superseded'],
			[1, 'active']
		]);

		await expect(activateSlaPolicyVersionMock('1')).rejects.toMatchObject({
			status: 409,
			code: 'sla_policy_version_already_active'
		});
	});
});
