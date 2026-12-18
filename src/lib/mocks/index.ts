import { dev } from '$app/environment';
import { env } from '$env/dynamic/public';

// Único ponto de ligar/desligar mocks. Em produção `dev` é constante `false`
// e as branches dos *.api.ts são eliminadas do bundle (DCE). O E2E desliga
// os mocks com PUBLIC_MOCKS_ENABLED=false para exercir a API HTTP real.
export const MOCKS_ENABLED = dev && env.PUBLIC_MOCKS_ENABLED !== 'false';

// Toggle por domínio — desligar tudo via MOCKS_ENABLED; novos domínios entram aqui.
// A anotação explícita mantém `MOCK_DOMAINS && MOCK_DOMAINS.<domínio>`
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
	slaReport: true;
	conversation: true;
	slaPolicy: true;
	exportPresets: true;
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
		slaReport: true,
		conversation: true,
		slaPolicy: true,
		exportPresets: true
	} as const);
