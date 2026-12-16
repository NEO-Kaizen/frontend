import type { PrioritizationCriterion, PrioritizationSuggestion } from '$lib/types/prioritization';

// Fixture compartilhada apenas pelos testes da sugestão (service, calculadora
// e painel). Não é usada em runtime. Espelha o contrato v1: 10 critérios,
// notas para todos e score coerente com a soma das notas (35/50, Alta).
export const PRIORITIZATION_SUGGESTION_FIXTURE = {
	notes: {
		impacto_operacional: 4,
		risco_operacional: 3,
		urgencia: 4,
		volumetria: 3,
		esforco_manual: 3,
		impacto_cliente: 3,
		prazo_regulatorio: 4,
		areas_impactadas: 3,
		alinhamento_estrategico: 4,
		complexidade_estimada: 4
	},
	score: 35,
	maxScore: 50,
	classification: 'Alta',
	justification:
		'A prioridade sugerida é Alta (35 de 50). Os critérios que mais contribuíram foram Impacto operacional (nota 4), Urgência (nota 4) e Prazo regulatório (nota 4).',
	rulesVersion: 'rules-v1',
	criteria: [
		{
			id: 'impacto_operacional',
			name: 'Impacto operacional',
			weight: 10,
			note: 4,
			isDefault: false,
			sources: [
				{
					field: 'operationalImpact',
					weight: 10,
					score: 4,
					isDefault: false
				}
			]
		},
		{
			id: 'risco_operacional',
			name: 'Risco operacional',
			weight: 10,
			note: 3,
			isDefault: true,
			sources: [
				{
					field: 'hasManualControls',
					weight: 10,
					score: 3,
					isDefault: true
				}
			]
		},
		{
			id: 'urgencia',
			name: 'Urgência',
			weight: 10,
			note: 4,
			isDefault: false,
			sources: [
				{
					field: 'desiredDeadline',
					weight: 10,
					score: 3,
					isDefault: false
				}
			]
		},
		{
			id: 'volumetria',
			name: 'Volumetria',
			weight: 10,
			note: 3,
			isDefault: false,
			sources: [
				{
					field: 'approximateVolume',
					weight: 10,
					score: 3,
					isDefault: false
				}
			]
		},
		{
			id: 'esforco_manual',
			name: 'Esforço manual',
			weight: 10,
			note: 3,
			isDefault: true,
			sources: [
				{
					field: 'estimatedMonthlyEffort',
					weight: 10,
					score: 3,
					isDefault: true
				}
			]
		},
		{
			id: 'impacto_cliente',
			name: 'Impacto no cliente',
			weight: 10,
			note: 3,
			isDefault: false,
			sources: [
				{
					field: 'clientImpact',
					weight: 10,
					score: 3,
					isDefault: false
				}
			]
		},
		{
			id: 'prazo_regulatorio',
			name: 'Prazo regulatório',
			weight: 10,
			note: 4,
			isDefault: false,
			sources: [
				{
					field: 'desiredDeadline',
					weight: 10,
					score: 3,
					isDefault: false
				}
			]
		},
		{
			id: 'areas_impactadas',
			name: 'Áreas impactadas',
			weight: 10,
			note: 3,
			isDefault: false,
			sources: [
				{
					field: 'dependsOnOtherAreas',
					weight: 10,
					score: 3,
					isDefault: false
				}
			]
		},
		{
			id: 'alinhamento_estrategico',
			name: 'Alinhamento estratégico',
			weight: 10,
			note: 4,
			isDefault: false,
			sources: [
				{
					field: 'justification',
					weight: 10,
					score: 3,
					isDefault: false
				}
			]
		},
		{
			id: 'complexidade_estimada',
			name: 'Complexidade estimada',
			weight: 10,
			note: 4,
			isDefault: false,
			sources: [
				{
					field: 'preliminaryComplexity',
					weight: 10,
					score: 3,
					isDefault: false
				}
			]
		}
	]
} satisfies PrioritizationSuggestion;

export const PRIORITIZATION_CRITERIA_FIXTURE = PRIORITIZATION_SUGGESTION_FIXTURE.criteria.map(
	({ id, name, weight }) => ({ id, name, weight })
) satisfies PrioritizationCriterion[];
