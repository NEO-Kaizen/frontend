/**
 * Contrato `sla-queue.v1` do WebSocket da fila RF01.
 *
 * Espelha o contrato certificado do backend (SLA-RF01-BE-TRP-001). O servidor
 * pode acrescentar campos dentro da v1; o cliente deve ignorá-los. Mensagens
 * do cliente são estritas.
 */
export const SLA_QUEUE_PROTOCOL = 'sla-queue.v1';
export const SLA_QUEUE_PATH = '/ws/sla-queue';

export type SlaQueueCustody = 'all' | 'assigned';
export type SlaQueueImpact = 'composicao' | 'ordenacao' | 'filtragem';
export type SlaQueueErrorCode =
	'mensagem_invalida' | 'sessao_encerrada' | 'acesso_revogado' | 'interno';

export interface SlaQueuePendingSummary {
	janelas: number;
	solicitacoesDistintas: number;
	protocolos: string[];
}

export interface SlaQueueReadyMessage {
	v: 1;
	tipo: 'pronto';
	custodia: SlaQueueCustody;
	pendentes: SlaQueuePendingSummary;
}

export interface SlaQueueWindowMessage {
	v: 1;
	tipo: 'janela';
	janelaId: string;
	inicio: number;
	fim: number;
	protocolos: string[];
	solicitacoesDistintas: number;
	impacto: SlaQueueImpact[];
	global: boolean;
	pendentes: SlaQueuePendingSummary;
}

export interface SlaQueueConfirmationMessage {
	v: 1;
	tipo: 'confirmacao';
	janelaId: string;
	efetivada: boolean;
	pendentes: SlaQueuePendingSummary;
}

export interface SlaQueueStateMessage {
	v: 1;
	tipo: 'estado';
	pendentes: SlaQueuePendingSummary;
}

export interface SlaQueueErrorMessage {
	v: 1;
	tipo: 'erro';
	codigo: SlaQueueErrorCode;
	mensagem: string;
}

export type SlaQueueServerMessage =
	| SlaQueueReadyMessage
	| SlaQueueWindowMessage
	| SlaQueueConfirmationMessage
	| SlaQueueStateMessage
	| SlaQueueErrorMessage;

export type SlaQueueClientMessage =
	{ v: 1; tipo: 'confirmacao'; janelaId: string } | { v: 1; tipo: 'retomada' };
