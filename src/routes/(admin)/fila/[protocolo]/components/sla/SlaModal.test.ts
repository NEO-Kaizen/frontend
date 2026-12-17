import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '$lib/types/auth';
import type { Permission } from '$lib/types/permission';
import type { SlaPauseStateResponse } from '$lib/types/sla';
import SlaModal from './SlaModal.svelte';

const mocks = vi.hoisted(() => ({
	page: {
		data: {
			user: null as SessionUser | null
		}
	},
	getSlaState: vi.fn(),
	pauseSla: vi.fn(),
	resumeSla: vi.fn(),
	toastAdd: vi.fn()
}));

vi.mock('$app/state', () => ({ page: mocks.page }));
vi.mock('$app/environment', () => ({ browser: true, dev: true }));
vi.mock('$env/dynamic/public', () => ({
	env: { PUBLIC_API_URL: 'http://localhost:3000' }
}));
vi.mock('$lib/states/toast.svelte', () => ({
	toastState: { add: mocks.toastAdd }
}));
vi.mock('$lib/services/sla.service', async (importOriginal) => {
	const actual = await importOriginal<typeof import('$lib/services/sla.service')>();
	return {
		...actual,
		getSlaState: mocks.getSlaState,
		pauseSla: mocks.pauseSla,
		resumeSla: mocks.resumeSla
	};
});

if (!Element.prototype.animate) {
	Object.defineProperty(Element.prototype, 'animate', {
		configurable: true,
		value: () => ({ cancel: () => {}, playState: 'finished', currentTime: 0 })
	});
}

const PROTOCOL = 'MAAT-6N2W-8VBM';

const NOT_PAUSED: SlaPauseStateResponse = {
	protocol: PROTOCOL,
	isPaused: false,
	currentPause: null,
	history: [
		{
			pauseId: 'pause-0',
			reason: 'requester',
			justification: 'Solicitante não respondeu',
			dependencyDescription: 'Aguardando resposta do solicitante',
			supplierName: null,
			externalProtocol: null,
			statusAtPause: { statusId: 2, name: 'Triagem' },
			startedAt: '2026-12-04T10:00:00.000Z',
			createdBy: { userId: 101, displayName: 'Maria Silva' },
			endedAt: '2026-12-04T11:00:00.000Z',
			durationMinutes: 60,
			endedBy: { userId: 102, displayName: 'João Souza' },
			resumeNote: 'Solicitante respondeu.'
		}
	],
	totalPausedMinutes: 45,
	calculatedAt: '2026-12-05T14:00:00.000Z'
};

const PAUSED: SlaPauseStateResponse = {
	...NOT_PAUSED,
	isPaused: true,
	currentPause: {
		pauseId: 'pause-1',
		reason: 'third_party',
		justification: 'Aguardando retorno do fornecedor',
		dependencyDescription: 'Fornecedor precisa confirmar a entrega',
		supplierName: 'Fornecedor Exemplo',
		externalProtocol: 'EXT-123',
		statusAtPause: { statusId: 3, name: 'Mapeamento' },
		startedAt: '2026-12-05T13:00:00.000Z',
		createdBy: { userId: 101, displayName: 'Maria Silva' }
	}
};

type ModalProps = {
	protocol: string;
	assigneeId: string | null;
	mappingAssigneeId: string | null;
	isTerminal: boolean;
	refreshKey?: number;
	onclose: () => void;
};

function makeUser(permissions: Permission[]): SessionUser {
	return {
		id: '1',
		name: 'Ana Analista',
		email: 'ana@exemplo.invalid',
		avatarUrl: null,
		profile: { id: '2', name: 'Analista', isRoot: false },
		isRoot: false,
		mustChangePassword: false,
		permissions
	};
}

function renderModal(overrides: Partial<ModalProps> = {}) {
	return render(SlaModal, {
		props: {
			protocol: PROTOCOL,
			assigneeId: '1',
			mappingAssigneeId: null,
			isTerminal: false,
			refreshKey: 0,
			onclose: vi.fn(),
			...overrides
		}
	});
}

async function openPauseForm(): Promise<HTMLElement> {
	await fireEvent.click(await screen.findByRole('button', { name: 'Pausar SLA' }));
	return screen.findByRole('dialog');
}

describe('SlaModal', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.page.data.user = makeUser([{ key: 'request:sla_pause', custody: 'assigned' }]);
	});

	it('fecha o modal pelo botão Fechar', async () => {
		const onclose = vi.fn();
		mocks.getSlaState.mockResolvedValue({ ok: true, data: NOT_PAUSED });

		renderModal({ onclose });
		await screen.findByRole('button', { name: 'Pausar SLA' });

		await fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));

		expect(onclose).toHaveBeenCalledOnce();
	});

	it.each([403, 404])(
		'mantém o modal aberto e mostra o erro quando o backend responde %s',
		async (status) => {
			mocks.getSlaState.mockResolvedValue({
				ok: false,
				error: { status, message: 'Sem acesso ao SLA.' }
			});

			renderModal();

			expect(
				await screen.findByRole('heading', { name: 'Prazo de Atendimento' })
			).toBeInTheDocument();
			expect(await screen.findByText('Sem acesso ao SLA.')).toBeInTheDocument();
		}
	);

	it('não exibe ações quando o usuário está fora da custódia', async () => {
		mocks.page.data.user = makeUser([{ key: 'request:sla_pause', custody: 'assigned' }]);
		mocks.getSlaState.mockResolvedValue({ ok: true, data: NOT_PAUSED });

		renderModal({ assigneeId: '2' });

		await screen.findByRole('heading', { name: 'Prazo de Atendimento' });
		expect(screen.queryByRole('button', { name: 'Pausar SLA' })).not.toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Retomar SLA' })).not.toBeInTheDocument();
	});

	it('recarrega o SLA quando refreshKey muda', async () => {
		mocks.getSlaState
			.mockResolvedValueOnce({ ok: true, data: NOT_PAUSED })
			.mockResolvedValueOnce({ ok: true, data: PAUSED });

		const { rerender } = renderModal();
		await screen.findByRole('button', { name: 'Pausar SLA' });

		await rerender({ refreshKey: 1 });

		await screen.findByRole('button', { name: 'Retomar SLA' });
		expect(mocks.getSlaState).toHaveBeenCalledTimes(2);
	});

	it('oculta ações quando o Status é terminal', async () => {
		mocks.getSlaState.mockResolvedValue({ ok: true, data: NOT_PAUSED });

		renderModal({ isTerminal: true });

		await screen.findByText(/Solicitação encerrada/);
		expect(screen.queryByRole('button', { name: 'Pausar SLA' })).not.toBeInTheDocument();
	});

	it('volta ao estado sem fechar o modal ao cancelar a pausa', async () => {
		const onclose = vi.fn();
		mocks.getSlaState.mockResolvedValue({ ok: true, data: NOT_PAUSED });

		renderModal({ onclose });
		const dialog = await openPauseForm();

		await fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

		expect(
			await screen.findByRole('heading', { name: 'Prazo de Atendimento' })
		).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Pausar SLA' })).toBeInTheDocument();
		expect(onclose).not.toHaveBeenCalled();
	});

	it('volta ao estado sem fechar o modal ao pressionar Escape no formulário de pausa', async () => {
		const onclose = vi.fn();
		mocks.getSlaState.mockResolvedValue({ ok: true, data: NOT_PAUSED });

		renderModal({ onclose });
		await openPauseForm();

		await fireEvent.keyDown(window, { key: 'Escape' });

		expect(
			await screen.findByRole('heading', { name: 'Prazo de Atendimento' })
		).toBeInTheDocument();
		expect(onclose).not.toHaveBeenCalled();
	});

	it('pausa com fornecedor, normaliza o payload e atualiza o estado', async () => {
		mocks.getSlaState.mockResolvedValue({ ok: true, data: NOT_PAUSED });
		mocks.pauseSla.mockResolvedValue({ ok: true, data: PAUSED });

		renderModal();
		const dialog = await openPauseForm();

		await fireEvent.change(within(dialog).getByLabelText('Motivo da pausa'), {
			target: { value: 'third_party' }
		});
		await fireEvent.input(within(dialog).getByLabelText('Justificativa'), {
			target: { value: '  Aguardando retorno  ' }
		});
		await fireEvent.input(within(dialog).getByLabelText('Descrição da dependência'), {
			target: { value: '  Fornecedor precisa responder  ' }
		});
		await fireEvent.input(await within(dialog).findByLabelText('Fornecedor ou terceiro'), {
			target: { value: '  Fornecedor Exemplo  ' }
		});
		await fireEvent.input(within(dialog).getByLabelText('Protocolo externo (opcional)'), {
			target: { value: '  EXT-123  ' }
		});
		await fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar pausa' }));

		await waitFor(() => {
			expect(mocks.pauseSla).toHaveBeenCalledWith(PROTOCOL, {
				reason: 'third_party',
				justification: 'Aguardando retorno',
				dependencyDescription: 'Fornecedor precisa responder',
				supplierName: 'Fornecedor Exemplo',
				externalProtocol: 'EXT-123'
			});
		});

		await screen.findByRole('button', { name: 'Retomar SLA' });
		expect(screen.getByRole('heading', { name: 'Prazo de Atendimento' })).toBeInTheDocument();
		expect(screen.getByText('45 min')).toBeInTheDocument();
		expect(mocks.toastAdd).toHaveBeenCalledWith('SLA pausado com sucesso.', 'success');
	});

	it('exige fornecedor no motivo terceiro antes de chamar a API', async () => {
		mocks.getSlaState.mockResolvedValue({ ok: true, data: NOT_PAUSED });

		renderModal();
		const dialog = await openPauseForm();

		await fireEvent.change(within(dialog).getByLabelText('Motivo da pausa'), {
			target: { value: 'third_party' }
		});
		await fireEvent.input(within(dialog).getByLabelText('Justificativa'), {
			target: { value: 'Aguardando retorno' }
		});
		await fireEvent.input(within(dialog).getByLabelText('Descrição da dependência'), {
			target: { value: 'Fornecedor precisa responder' }
		});
		await fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar pausa' }));

		expect(
			await screen.findByText('Informe o fornecedor ou terceiro envolvido.')
		).toBeInTheDocument();
		expect(mocks.pauseSla).not.toHaveBeenCalled();
	});

	it('volta ao estado e recarrega o SLA em sla_already_paused', async () => {
		mocks.getSlaState
			.mockResolvedValueOnce({ ok: true, data: NOT_PAUSED })
			.mockResolvedValueOnce({ ok: true, data: PAUSED });
		mocks.pauseSla.mockResolvedValue({
			ok: false,
			error: {
				status: 409,
				code: 'sla_already_paused',
				retryable: false,
				message: 'O SLA desta solicitação já está pausado.'
			}
		});

		renderModal();
		const dialog = await openPauseForm();

		await fireEvent.change(within(dialog).getByLabelText('Motivo da pausa'), {
			target: { value: 'requester' }
		});
		await fireEvent.input(within(dialog).getByLabelText('Justificativa'), {
			target: { value: 'Aguardando retorno' }
		});
		await fireEvent.input(within(dialog).getByLabelText('Descrição da dependência'), {
			target: { value: 'Solicitante precisa responder' }
		});
		await fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar pausa' }));

		await screen.findByRole('button', { name: 'Retomar SLA' });
		expect(screen.getByRole('heading', { name: 'Prazo de Atendimento' })).toBeInTheDocument();
		await waitFor(() => expect(mocks.getSlaState).toHaveBeenCalledTimes(2));
		expect(mocks.toastAdd).toHaveBeenCalledWith(
			'O SLA desta solicitação já está pausado.',
			'error'
		);
	});

	it('volta ao estado e recarrega o SLA em sla_not_paused ao retomar', async () => {
		mocks.getSlaState
			.mockResolvedValueOnce({ ok: true, data: PAUSED })
			.mockResolvedValueOnce({ ok: true, data: NOT_PAUSED });
		mocks.resumeSla.mockResolvedValue({
			ok: false,
			error: {
				status: 409,
				code: 'sla_not_paused',
				retryable: false,
				message: 'O SLA desta solicitação não está pausado.'
			}
		});

		renderModal();
		await fireEvent.click(await screen.findByRole('button', { name: 'Retomar SLA' }));
		const dialog = await screen.findByRole('dialog');
		await fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar retomada' }));

		await screen.findByRole('button', { name: 'Pausar SLA' });
		expect(screen.getByRole('heading', { name: 'Prazo de Atendimento' })).toBeInTheDocument();
		await waitFor(() => expect(mocks.getSlaState).toHaveBeenCalledTimes(2));
		expect(mocks.toastAdd).toHaveBeenCalledWith(
			'O SLA desta solicitação não está pausado.',
			'error'
		);
	});

	it('retoma o SLA com nota opcional e volta ao estado ativo', async () => {
		mocks.getSlaState.mockResolvedValue({ ok: true, data: PAUSED });
		mocks.resumeSla.mockResolvedValue({ ok: true, data: NOT_PAUSED });

		renderModal();
		await fireEvent.click(await screen.findByRole('button', { name: 'Retomar SLA' }));
		const dialog = await screen.findByRole('dialog');

		await fireEvent.input(within(dialog).getByLabelText('Nota de retomada (opcional)'), {
			target: { value: '  Fornecedor respondeu  ' }
		});
		await fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar retomada' }));

		await waitFor(() => {
			expect(mocks.resumeSla).toHaveBeenCalledWith(PROTOCOL, {
				resumeNote: 'Fornecedor respondeu'
			});
		});

		await screen.findByRole('button', { name: 'Pausar SLA' });
		expect(mocks.toastAdd).toHaveBeenCalledWith('SLA retomado com sucesso.', 'success');
	});
});
