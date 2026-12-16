import { describe, expect, it } from 'vitest';
import type { RequesterRequestDetails } from '$lib/types/requester-tracking';
import {
	isRequesterDraftDirty,
	queueRequesterEditAttachments,
	toRequesterEditDraft,
	toRequesterUpdatePayload,
	validateRequesterEditDraft
} from './requester-edit-validation';

function requestDetails(
	schedulePreferences: string[] | null = null,
	attachmentCount = 0
): RequesterRequestDetails {
	return {
		protocol: 'MAAT-RF27-TEST',
		status: 'Solicitação enviada',
		openedAt: '2026-01-01T10:00:00.000Z',
		lastUpdate: '2026-01-01T10:00:00.000Z',
		meeting: null,
		lastTechnicalMessage: null,
		requester: {
			fullName: 'Marcos Silva',
			area: 'Operações',
			department: 'Financeiro',
			corporateEmail: 'marcos@example.com',
			manager: 'Carlos Mendes',
			additionalContact: ''
		},
		demand: {
			title: 'Automatizar processo',
			processName: 'Fechamento mensal',
			requestType: 'Automação',
			category: 'Automação',
			description: 'Descrição do processo.',
			problem: 'Problema atual.',
			justification: 'Justificativa.',
			expectedResult: 'Resultado esperado.'
		},
		canEdit: true,
		canCancel: false,
		canReopen: false,
		operational: {
			processDescription: 'Descrição operacional.',
			processSteps: 'Etapas do processo.',
			systemsUsed: 'Sistema interno',
			executionFrequency: 'Mensal',
			volumetry: '100',
			peopleInvolved: 2,
			averageExecutionTime: '1 hora',
			monthlyEffortHours: 2,
			hasManualControls: false,
			mainRisks: 'Riscos operacionais.',
			clientImpact: 'Impacto no cliente.',
			operationalImpact: 'Baixo',
			desiredDeadline: '2099-12-31',
			perceivedCriticality: 'Baixa'
		},
		schedulePreferences,
		mappingDate: null,
		attachments: Array.from({ length: attachmentCount }, (_, index) => ({
			id: `attachment-${index}`,
			fileName: `existing-${index}.pdf`,
			mimeType: 'application/pdf',
			sizeBytes: 128,
			origin: 'request' as const,
			downloadUrl: '',
			canDownload: false
		}))
	};
}

describe('edição do solicitante — horários e anexos', () => {
	it('omite schedulePreferences do payload quando os horários não mudaram', () => {
		const original = requestDetails(['2099-12-31T10:30']);
		const draft = toRequesterEditDraft(original);

		expect(toRequesterUpdatePayload(draft, original)).not.toHaveProperty('schedulePreferences');
	});

	it('inclui schedulePreferences no payload quando os horários mudaram', () => {
		const original = requestDetails(['2099-12-31T10:30']);
		const draft = toRequesterEditDraft(original);
		draft.schedulePreferences = ['2099-12-31T11:30'];

		expect(toRequesterUpdatePayload(draft, original).schedulePreferences).toEqual([
			'2099-12-31T11:30'
		]);
	});

	it('detecta alteração somente de anexos novos', () => {
		const original = requestDetails();
		const draft = toRequesterEditDraft(original);
		draft.newAttachments = [new File(['conteúdo'], 'novo.pdf', { type: 'application/pdf' })];

		expect(isRequesterDraftDirty(draft, original)).toBe(true);
	});

	it('conta anexos existentes junto com os novos, permitindo cinco no total', () => {
		const original = requestDetails(null, 4);
		const draft = toRequesterEditDraft(original);
		draft.newAttachments = [new File(['conteúdo'], 'novo.pdf', { type: 'application/pdf' })];

		expect(
			validateRequesterEditDraft(draft, original.operational.desiredDeadline)
		).not.toHaveProperty('attachments');
	});

	it('rejeita quando os anexos existentes e novos excedem cinco', () => {
		const original = requestDetails(null, 4);
		const draft = toRequesterEditDraft(original);
		draft.newAttachments = [
			new File(['um'], 'um.pdf', { type: 'application/pdf' }),
			new File(['dois'], 'dois.pdf', { type: 'application/pdf' })
		];

		expect(validateRequesterEditDraft(draft, original.operational.desiredDeadline)).toHaveProperty(
			'attachments',
			'Máximo de 5 anexos por solicitação.'
		);
	});

	it('permite substituir um anexo marcado para remoção', () => {
		const original = requestDetails(null, 5);
		const draft = toRequesterEditDraft(original);
		draft.removeAttachmentIds = [original.attachments[0].id];
		draft.newAttachments = [new File(['novo'], 'substituto.pdf', { type: 'application/pdf' })];

		expect(
			validateRequesterEditDraft(draft, original.operational.desiredDeadline)
		).not.toHaveProperty('attachments');

		const queued = queueRequesterEditAttachments([], draft.newAttachments, 5 - 1);
		expect(queued.files).toEqual(draft.newAttachments);
		expect(queued.error).toBeNull();
	});

	it('omite removeAttachmentIds do payload quando nada foi marcado', () => {
		const original = requestDetails(null, 2);
		const draft = toRequesterEditDraft(original);

		expect(draft.removeAttachmentIds).toEqual([]);
		expect(toRequesterUpdatePayload(draft, original)).not.toHaveProperty('removeAttachmentIds');
	});

	it('inclui removeAttachmentIds no payload quando há anexos marcados', () => {
		const original = requestDetails(null, 2);
		const draft = toRequesterEditDraft(original);
		draft.removeAttachmentIds = [original.attachments[1].id];

		expect(toRequesterUpdatePayload(draft, original)).toHaveProperty('removeAttachmentIds', [
			original.attachments[1].id
		]);
	});

	it('marca o rascunho como sujo ao remover e volta a limpo ao desfazer', () => {
		const original = requestDetails(null, 1);
		const draft = toRequesterEditDraft(original);

		draft.removeAttachmentIds = [original.attachments[0].id];
		expect(isRequesterDraftDirty(draft, original)).toBe(true);

		draft.removeAttachmentIds = [];
		expect(isRequesterDraftDirty(draft, original)).toBe(false);
	});

	it('valida formato, quantidade e distinção dos horários', () => {
		const original = requestDetails(['2099-12-31T10:30']);
		const draft = toRequesterEditDraft(original);

		draft.schedulePreferences = ['2099-12-31T10:30', '2099-12-31T11:30', '2099-12-31T12:30'];
		expect(
			validateRequesterEditDraft(draft, original.operational.desiredDeadline)
		).not.toHaveProperty('schedulePreferences');

		draft.schedulePreferences = ['2099-12-31T10:30', '2099-12-31T10:30'];
		expect(validateRequesterEditDraft(draft, original.operational.desiredDeadline)).toHaveProperty(
			'schedulePreferences',
			'Horários duplicados não são permitidos.'
		);

		draft.schedulePreferences = ['2099-02-30T10:30'];
		expect(validateRequesterEditDraft(draft, original.operational.desiredDeadline)).toHaveProperty(
			'schedulePreferences.0',
			'Horário inexistente no calendário.'
		);

		draft.schedulePreferences = [];
		expect(validateRequesterEditDraft(draft, original.operational.desiredDeadline)).toHaveProperty(
			'schedulePreferences',
			'Selecione pelo menos 1 opção de horário.'
		);
	});

	it('valida tipo e tamanho dos arquivos novos', () => {
		const original = requestDetails();
		const draft = toRequesterEditDraft(original);
		draft.newAttachments = [new File(['texto'], 'arquivo.txt', { type: 'text/plain' })];

		expect(validateRequesterEditDraft(draft, original.operational.desiredDeadline)).toHaveProperty(
			'attachments'
		);

		draft.newAttachments = [
			new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'grande.pdf', {
				type: 'application/pdf'
			})
		];
		expect(validateRequesterEditDraft(draft, original.operational.desiredDeadline)).toHaveProperty(
			'attachments',
			'“grande.pdf” excede o tamanho máximo de 10 MB.'
		);
	});
});
