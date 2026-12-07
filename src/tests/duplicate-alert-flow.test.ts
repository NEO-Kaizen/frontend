import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DuplicateCheckOutcome } from '$lib/services/duplicate.service';
import { DUPLICATE_ALERT_RECHECK_MS } from '../routes/(public)/solicitacao/components/solicitation-form/duplicate-alert-flow.svelte';

const service = vi.hoisted(() => ({
	checkDemandDuplicates: vi.fn()
}));

vi.mock('$lib/services/duplicate.service', () => service);

import DuplicateAlertFlowHarness from './duplicate-alert-flow-harness.svelte';

const NOW = new Date('2026-01-01T12:00:00Z');

const item = {
	publicId: '8f14e45f-ea3a-4b2c-9c1d-1f7a5e6b2c90',
	title: 'Automatizar conciliação bancária',
	summary: 'Conferência de extratos e lançamentos com trilha de auditoria.',
	category: 'Automação',
	status: 'Concluída',
	period: '2026-Q4'
};

const high: DuplicateCheckOutcome = { action: 'block', items: [item] };
const updatedHigh: DuplicateCheckOutcome = {
	action: 'block',
	items: [
		item,
		{
			...item,
			publicId: '3c59dc04-8a3b-4c2d-9e1f-2b6a7c8d9e01',
			title: 'Automatizar conciliação contábil',
			period: '2026-Q3'
		}
	]
};
const none: DuplicateCheckOutcome = { action: 'allow', shouldMemoize: true };
const retryable: DuplicateCheckOutcome = { action: 'allow', shouldMemoize: false };

function resolveButton() {
	return screen.getByRole('button', { name: 'resolve' });
}

function moveClock(elapsedMs: number): void {
	vi.setSystemTime(new Date(NOW.getTime() + elapsedMs));
}

describe('createDuplicateAlertFlow', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(NOW);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('anuncia a checagem e abre o modal na alta', async () => {
		let resolveCheck!: (outcome: DuplicateCheckOutcome) => void;
		service.checkDemandDuplicates.mockImplementation(
			() =>
				new Promise((resolve) => {
					resolveCheck = resolve;
				})
		);
		render(DuplicateAlertFlowHarness);

		await fireEvent.click(resolveButton());
		await waitFor(() => expect(screen.getByTestId('checking')).toHaveTextContent('yes'));
		expect(screen.getByTestId('announcement')).toHaveTextContent(
			'Verificando possíveis duplicidades…'
		);

		resolveCheck(high);
		await waitFor(() => expect(screen.getByTestId('decision')).toHaveTextContent('blocked'));
		expect(screen.getByTestId('dialog')).toHaveTextContent('yes');
		expect(screen.getByTestId('announcement')).toHaveTextContent('');
	});

	it('fecha o modal ao aceitar mesmo assim', async () => {
		service.checkDemandDuplicates.mockResolvedValue(high);
		render(DuplicateAlertFlowHarness);

		await fireEvent.click(resolveButton());
		await waitFor(() => expect(screen.getByTestId('decision')).toHaveTextContent('blocked'));
		expect(screen.getByTestId('dialog')).toHaveTextContent('yes');
		expect(screen.getByTestId('high')).toHaveTextContent('1');

		await fireEvent.click(screen.getByRole('button', { name: 'accept' }));
		expect(screen.getByTestId('dialog')).toHaveTextContent('no');
	});

	it('memoiza a resposta sem resultados e repete a consulta em erro recuperável', async () => {
		service.checkDemandDuplicates.mockResolvedValueOnce(none);
		render(DuplicateAlertFlowHarness);

		await fireEvent.click(resolveButton());
		await waitFor(() => expect(screen.getByTestId('decision')).toHaveTextContent('advance'));
		await fireEvent.click(resolveButton());
		await waitFor(() => expect(screen.getByTestId('decision')).toHaveTextContent('advance'));
		expect(service.checkDemandDuplicates).toHaveBeenCalledTimes(1);

		await fireEvent.click(screen.getByRole('button', { name: 'edit' }));
		service.checkDemandDuplicates.mockResolvedValue(retryable);
		await fireEvent.click(resolveButton());
		await waitFor(() => expect(service.checkDemandDuplicates).toHaveBeenCalledTimes(2));
	});

	it('reusa o alerta dentro do TTL sem repetir a consulta', async () => {
		service.checkDemandDuplicates.mockResolvedValue(high);
		render(DuplicateAlertFlowHarness);

		await fireEvent.click(resolveButton());
		await waitFor(() => expect(screen.getByTestId('high')).toHaveTextContent('1'));

		await fireEvent.click(resolveButton());
		await waitFor(() => expect(screen.getByTestId('decision')).toHaveTextContent('blocked'));
		expect(screen.getByTestId('dialog')).toHaveTextContent('yes');
		expect(screen.getByTestId('high')).toHaveTextContent('1');
		expect(service.checkDemandDuplicates).toHaveBeenCalledTimes(1);
	});

	it('não renova o TTL ao reusar o alerta e reconsulta quando a checagem original vence', async () => {
		service.checkDemandDuplicates.mockResolvedValueOnce(high).mockResolvedValue(updatedHigh);
		render(DuplicateAlertFlowHarness);

		await fireEvent.click(resolveButton());
		await waitFor(() => expect(screen.getByTestId('high')).toHaveTextContent('1'));

		moveClock(10_000);
		await fireEvent.click(resolveButton());
		await waitFor(() => expect(screen.getByTestId('decision')).toHaveTextContent('blocked'));
		expect(screen.getByTestId('high')).toHaveTextContent('1');
		expect(service.checkDemandDuplicates).toHaveBeenCalledTimes(1);

		moveClock(DUPLICATE_ALERT_RECHECK_MS + 1_000);
		await fireEvent.click(resolveButton());

		await waitFor(() => expect(service.checkDemandDuplicates).toHaveBeenCalledTimes(2));
		await waitFor(() => expect(screen.getByTestId('high')).toHaveTextContent('2'));
		expect(screen.getByTestId('decision')).toHaveTextContent('blocked');
	});

	it('reconsulta ao revisar e avançar imediatamente, sem esperar o TTL', async () => {
		service.checkDemandDuplicates.mockResolvedValueOnce(high).mockResolvedValue(updatedHigh);
		render(DuplicateAlertFlowHarness);

		await fireEvent.click(resolveButton());
		await waitFor(() => expect(screen.getByTestId('high')).toHaveTextContent('1'));

		await fireEvent.click(screen.getByRole('button', { name: 'review' }));
		expect(screen.getByTestId('dialog')).toHaveTextContent('no');

		await fireEvent.click(resolveButton());

		await waitFor(() => expect(service.checkDemandDuplicates).toHaveBeenCalledTimes(2));
		await waitFor(() => expect(screen.getByTestId('high')).toHaveTextContent('2'));
		expect(screen.getByTestId('decision')).toHaveTextContent('blocked');
		expect(screen.getByTestId('dialog')).toHaveTextContent('yes');
	});

	it('mantém o alerta ao falhar a revalidação e continua bloqueando', async () => {
		service.checkDemandDuplicates.mockResolvedValueOnce(high).mockResolvedValue(retryable);
		render(DuplicateAlertFlowHarness);

		await fireEvent.click(resolveButton());
		await waitFor(() => expect(screen.getByTestId('high')).toHaveTextContent('1'));

		moveClock(DUPLICATE_ALERT_RECHECK_MS);
		await fireEvent.click(resolveButton());

		await waitFor(() => expect(service.checkDemandDuplicates).toHaveBeenCalledTimes(2));
		expect(screen.getByTestId('decision')).toHaveTextContent('blocked');
		expect(screen.getByTestId('high')).toHaveTextContent('1');
		expect(screen.getByTestId('dialog')).toHaveTextContent('yes');
	});

	it('revalida a resposta sem resultados após o TTL', async () => {
		service.checkDemandDuplicates.mockResolvedValue(none);
		render(DuplicateAlertFlowHarness);

		await fireEvent.click(resolveButton());
		await waitFor(() => expect(screen.getByTestId('decision')).toHaveTextContent('advance'));
		await fireEvent.click(resolveButton());
		await waitFor(() => expect(service.checkDemandDuplicates).toHaveBeenCalledTimes(1));

		moveClock(DUPLICATE_ALERT_RECHECK_MS);
		await fireEvent.click(resolveButton());

		await waitFor(() => expect(service.checkDemandDuplicates).toHaveBeenCalledTimes(2));
		expect(screen.getByTestId('decision')).toHaveTextContent('advance');
	});

	it('descarta o alerta e o destino pendente quando a Demanda muda', async () => {
		service.checkDemandDuplicates.mockResolvedValue(high);
		render(DuplicateAlertFlowHarness);

		await fireEvent.click(screen.getByRole('button', { name: 'pending' }));
		expect(screen.getByTestId('pending')).toHaveTextContent('4');

		await fireEvent.click(resolveButton());
		await waitFor(() => expect(screen.getByTestId('high')).toHaveTextContent('1'));

		await fireEvent.click(screen.getByRole('button', { name: 'edit' }));
		expect(screen.getByTestId('high')).toHaveTextContent('0');
		expect(screen.getByTestId('pending')).toHaveTextContent('');
	});

	it('descarta resposta atrasada quando a etapa deixa de ser a Demanda', async () => {
		let resolveCheck!: (outcome: DuplicateCheckOutcome) => void;
		service.checkDemandDuplicates.mockImplementation(
			() =>
				new Promise((resolve) => {
					resolveCheck = resolve;
				})
		);
		render(DuplicateAlertFlowHarness);

		await fireEvent.click(resolveButton());
		await waitFor(() => expect(screen.getByTestId('checking')).toHaveTextContent('yes'));

		await fireEvent.click(screen.getByRole('button', { name: 'step3' }));
		resolveCheck(high);

		await waitFor(() => expect(screen.getByTestId('checking')).toHaveTextContent('no'));
		expect(screen.getByTestId('high')).toHaveTextContent('0');
		expect(screen.getByTestId('dialog')).toHaveTextContent('no');
	});

	it('descarta resposta atrasada após reset durante o POST', async () => {
		let resolveCheck!: (outcome: DuplicateCheckOutcome) => void;
		service.checkDemandDuplicates.mockImplementation(
			() =>
				new Promise((resolve) => {
					resolveCheck = resolve;
				})
		);
		render(DuplicateAlertFlowHarness);

		await fireEvent.click(resolveButton());
		await waitFor(() => expect(screen.getByTestId('checking')).toHaveTextContent('yes'));

		await fireEvent.click(screen.getByRole('button', { name: 'reset' }));
		expect(screen.getByTestId('checking')).toHaveTextContent('no');

		resolveCheck(high);
		await waitFor(() => expect(screen.getByTestId('high')).toHaveTextContent('0'));
		expect(screen.getByTestId('dialog')).toHaveTextContent('no');
	});

	it('descarta resposta atrasada após editar a Demanda durante o POST', async () => {
		let resolveCheck!: (outcome: DuplicateCheckOutcome) => void;
		service.checkDemandDuplicates.mockImplementation(
			() =>
				new Promise((resolve) => {
					resolveCheck = resolve;
				})
		);
		render(DuplicateAlertFlowHarness);

		await fireEvent.click(resolveButton());
		await waitFor(() => expect(screen.getByTestId('checking')).toHaveTextContent('yes'));

		await fireEvent.click(screen.getByRole('button', { name: 'edit' }));
		resolveCheck(high);

		await waitFor(() => expect(screen.getByTestId('checking')).toHaveTextContent('no'));
		expect(screen.getByTestId('high')).toHaveTextContent('0');
		expect(screen.getByTestId('dialog')).toHaveTextContent('no');
	});
});
