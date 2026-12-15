import type { PrioritizationSignalField } from '$lib/types/prioritization';

/** Rótulos humanos dos Sinais de priorização exibidos na Sugestão. */
export const PRIORITIZATION_SIGNAL_LABELS: Record<PrioritizationSignalField, string> = {
	operationalImpact: 'Impacto operacional',
	perceivedCriticality: 'Criticidade percebida',
	hasManualControls: 'Controles manuais',
	mainRisks: 'Riscos principais',
	desiredDeadline: 'Prazo desejado',
	executionFrequency: 'Frequência de execução',
	approximateVolume: 'Volume aproximado',
	peopleInvolved: 'Pessoas envolvidas',
	estimatedMonthlyEffort: 'Esforço mensal estimado',
	averageDuration: 'Duração média',
	clientImpact: 'Impacto no cliente',
	dependsOnOtherAreas: 'Depende de outras áreas',
	otherAreasDetail: 'Detalhe das áreas',
	justification: 'Justificativa da solicitação',
	requestType: 'Tipo de solicitação',
	preliminaryComplexity: 'Complexidade preliminar',
	processSteps: 'Etapas do processo',
	systemsUsed: 'Sistemas utilizados'
};
