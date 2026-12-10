import type {
	SlaAssignmentTargetId,
	SlaNonStageMode,
	SlaReportStageRow,
	SlaStageKey
} from '$lib/types/sla-report';

// Rótulos de exibição do RF15 — fonte única para tela, mock e testes.

const STAGE_LABELS: Record<Exclude<SlaStageKey, 'assignment'>, string> = {
	triage: 'Triagem',
	mapping: 'Mapeamento',
	development: 'Desenvolvimento',
	homologation: 'Homologação'
};

const ASSIGNMENT_LABELS: Record<SlaAssignmentTargetId, string> = {
	2: 'Distribuição → Triagem',
	3: 'Distribuição → Mapeamento'
};

export const SLA_NON_STAGE_MODE_LABELS: Record<SlaNonStageMode, string> = {
	pause: 'Pausa',
	wait: 'Espera',
	close_cycle: 'Decisão',
	close_cycle_wait: 'Decisão com espera'
};

export function getSlaStageLabel(row: Pick<SlaReportStageRow, 'stageKey' | 'nextStageId'>): string {
	if (row.stageKey === 'assignment') {
		return row.nextStageId ? ASSIGNMENT_LABELS[row.nextStageId] : 'Distribuição';
	}

	return STAGE_LABELS[row.stageKey];
}
