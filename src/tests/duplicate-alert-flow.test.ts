import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DuplicateCheckOutcome } from '$lib/services/duplicate.service';

const service = vi.hoisted(() => ({
	checkDemandDuplicates: vi.fn()
}));

vi.mock('$lib/services/duplicate.service', () => service);

import DuplicateAlertFlowHarness from './duplicate-alert-flow-harness.svelte';

const item = {
	publicId: '8f14e45f-ea3a-4b2c-9c1d-1f7a5e6b2c90',
	title: 'Automatizar conciliação bancária',
	summary: 'Conferência de extratos e lançamentos com trilha de auditoria.',
	category: 'Automação',
	status: 'Concluída',
	period: '2026-Q4'
};

const medium: DuplicateCheckOutcome = { action: 'warn', items: [item] };
const high: DuplicateCheckOutcome = { action: 'block', items: [item] };
const none: DuplicateCheckOutcome = { action: 'allow', shouldMemoize: true };
const retryable: DuplicateCheckOutcome = { action: 'allow', shouldMemoize: false };

function resolveButton() {
	return screen.getByRole('button', { name: 'resolve' });
}

describe('createDuplicateAlertFlow', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it('mostra a média na primeira decisão e libera na segunda sem novo POST', async () => {
		service.checkDemandDuplicates.mockResolvedValue(medium);
		render(DuplicateAlertFlowHarness);

		await fireEvent.click(resolveButton());
		await waitFor(() => expect(screen.getByTestId('decision')).toHaveTextContent('show-medium'));
		expect(screen.getByTestId('medium')).toHaveTextContent('yes');
		expect(screen.getByTestId('announcement')).toHaveTextContent(
			'Encontramos solicitações com características em comum.'
		);

		await fireEvent.click(resolveButton());
		await waitFor(() => expect(screen.getByTestId('decision')).toHaveTextContent('advance'));
		expect(service.checkDemandDuplicates).toHaveBeenCalledTimes(1);
	});

	it('abre o modal na alta e fecha ao aceitar mesmo assim', async () => {
		service.checkDemandDuplicates.mockResolvedValue(high);
		render(DuplicateAlertFlowHarness);

		await fireEvent.click(resolveButton());
		await waitFor(() => expect(screen.getByTestId('decision')).toHaveTextContent('blocked'));
		expect(screen.getByTestId('dialog')).toHaveTextContent('yes');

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

	it('descarta o alerta e o destino pendente quando a Demanda muda', async () => {
		service.checkDemandDuplicates.mockResolvedValue(medium);
		render(DuplicateAlertFlowHarness);

		await fireEvent.click(screen.getByRole('button', { name: 'pending' }));
		expect(screen.getByTestId('pending')).toHaveTextContent('4');

		await fireEvent.click(resolveButton());
		await waitFor(() => expect(screen.getByTestId('medium')).toHaveTextContent('yes'));

		await fireEvent.click(screen.getByRole('button', { name: 'edit' }));
		expect(screen.getByTestId('medium')).toHaveTextContent('no');
		expect(screen.getByTestId('pending')).toHaveTextContent('');
	});

	it('não considera a média quando a etapa atual não é a Demanda', async () => {
		service.checkDemandDuplicates.mockResolvedValue(medium);
		render(DuplicateAlertFlowHarness);

		await fireEvent.click(resolveButton());
		await waitFor(() => expect(screen.getByTestId('medium')).toHaveTextContent('yes'));

		await fireEvent.click(screen.getByRole('button', { name: 'step3' }));
		expect(screen.getByTestId('medium')).toHaveTextContent('no');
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

		resolveCheck(medium);
		await waitFor(() => expect(screen.getByTestId('medium')).toHaveTextContent('no'));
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
		resolveCheck(medium);

		await waitFor(() => expect(screen.getByTestId('checking')).toHaveTextContent('no'));
		expect(screen.getByTestId('medium')).toHaveTextContent('no');
		expect(screen.getByTestId('dialog')).toHaveTextContent('no');
	});
});
