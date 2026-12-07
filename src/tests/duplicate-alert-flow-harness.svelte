<script lang="ts">
	import { createDuplicateAlertFlow } from '../routes/(public)/solicitacao/components/solicitation-form/duplicate-alert-flow.svelte';
	import type { DemandBlock } from '$lib/types/request';

	let demand = $state<DemandBlock>({
		title: 'Automatizar conciliação bancária',
		category: 'Automação',
		processName: 'Conciliação bancária mensal',
		requestType: 'Automação',
		description: 'Conferência de extratos.',
		problem: 'Retrabalho no fechamento.',
		justification: 'Ganhar eficiência.',
		expectedResult: 'Conciliação automática.'
	});
	let currentStep = $state(2);
	let decision = $state('');

	const flow = createDuplicateAlertFlow({
		getDemand: () => ({ ...demand }),
		isOnDemandStep: () => currentStep === 2
	});

	async function resolveDecision(): Promise<void> {
		decision = await flow.resolveAdvanceDecision();
	}
</script>

<button type="button" onclick={resolveDecision}>resolve</button>
<button type="button" onclick={() => flow.review()}>review</button>
<button type="button" onclick={() => flow.acceptDuplicates()}>accept</button>
<button type="button" onclick={() => flow.setPendingDestination(4)}>pending</button>
<button type="button" onclick={() => (demand = { ...demand, title: 'Título revisado' })}
	>edit</button
>
<button type="button" onclick={() => (currentStep = 3)}>step3</button>
<button type="button" onclick={() => flow.reset()}>reset</button>

<p data-testid="decision">{decision}</p>
<p data-testid="checking">{flow.isChecking ? 'yes' : 'no'}</p>
<p data-testid="high">{flow.highItems.length}</p>
<p data-testid="dialog">{flow.isDialogOpen ? 'yes' : 'no'}</p>
<p data-testid="pending">{flow.activePendingStepId ?? ''}</p>
<p data-testid="announcement">{flow.announcement}</p>
