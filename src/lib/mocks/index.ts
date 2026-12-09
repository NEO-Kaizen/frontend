import { dev } from '$app/environment';

// �snico ponto de ligar/desligar mocks. Em produ��ǜo `dev` Ǹ constante `false`
// e as branches dos *.api.ts sǜo eliminadas do bundle (DCE).
export const MOCKS_ENABLED = true;

// Toggle por dom��nio �?" desligar tudo via MOCKS_ENABLED; novos dom��nios entram aqui.
// A anota��ǜo expl��cita mantǸm `MOCK_DOMAINS && MOCK_DOMAINS.<dom��nio>`
// compilando mesmo com `MOCKS_ENABLED = false` (sem ela o tipo colapsa
// para `false` e os acessos viram `never`, quebrando o `check`).
type MockDomains = {
	auth: true;
	dashboard: true;
	reports: true;
	request: true;
	portalConfig: true;
	users: true;
	profiles: true;
	prioritization: true;
	pendingItems: true;
	triage: true;
	mapping: true;
	internalNotes: true;
	auditHistory: true;
	notifications: true;
	statusTimes: true;
	duplicates: true;
	conversation: true;
	slaPolicy: true;
};
export const MOCK_DOMAINS: false | MockDomains =
	dev &&
	MOCKS_ENABLED &&
	({
		auth: true,
		dashboard: true,
		reports: true,
		request: true,
		portalConfig: true,
		users: true,
		profiles: true,
		prioritization: true,
		pendingItems: true,
		triage: true,
		mapping: true,
		internalNotes: true,
		auditHistory: true,
		notifications: true,
		statusTimes: true,
		duplicates: true,
		conversation: true,
		slaPolicy: true
	} as const);
