import type { PrioritizationCriterion, PrioritizationSuggestion } from '$lib/types/prioritization';

// Fixture compartilhada apenas pelos testes da sugestão (service, calculadora
// e painel). Não é usada em runtime.
export const PRIORITIZATION_CRITERIA_FIXTURE = [
	{ id: 'impacto_operacional', name: 'Impacto operacional', weight: 10 },
	{ id: 'risco_operacional', name: 'Risco operacional', weight: 10 }
] satisfies PrioritizationCriterion[];

export const PRIORITIZATION_SUGGESTION_FIXTURE = {
	notes: {
		impacto_operacional: 4,
		risco_operacional: 3
	},
	score: 35,
	maxScore: 50,
	classification: 'Alta',
	justification: 'Justificativa fixa das regras v1.',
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
		}
	]
} satisfies PrioritizationSuggestion;
