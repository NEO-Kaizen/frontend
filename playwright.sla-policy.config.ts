import { defineConfig, devices } from '@playwright/test';
import {
	E2E_SLA_API_ORIGIN,
	E2E_SLA_FRONTEND_ORIGIN,
	E2E_SLA_FRONTEND_PORT
} from './tests/e2e/support/sla-policy';

// RF10 #367: a spec usa um mock HTTP próprio, inclusive para /auth/me no
// server load. Roda sobre o build de preview porque os mocks internos de dev
// interceptariam /auth/me e /sla-policy antes do servidor HTTP.
export default defineConfig({
	testDir: './tests/e2e',
	testMatch: '**/sla-policy.spec.ts',
	fullyParallel: false,
	forbidOnly: !!process.env.CI,
	retries: 0,
	workers: 1,
	timeout: 60_000,
	expect: { timeout: 5_000 },
	reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/sla-policy' }]],
	outputDir: 'test-results/sla-policy',
	use: {
		baseURL: E2E_SLA_FRONTEND_ORIGIN,
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure',
		...devices['Desktop Chrome']
	},
	webServer: {
		command: `npm run build && npm run preview -- --host ${E2E_SLA_API_ORIGIN.hostname} --port ${E2E_SLA_FRONTEND_PORT} --strictPort`,
		url: E2E_SLA_FRONTEND_ORIGIN,
		reuseExistingServer: false,
		timeout: 180_000,
		env: {
			...process.env,
			PUBLIC_API_URL: E2E_SLA_API_ORIGIN.origin,
			// Sem isso, um API_INTERNAL_URL de .env reescreveria os fetches SSR
			// para o backend real e a suíte deixaria de ser determinística.
			API_INTERNAL_URL: E2E_SLA_API_ORIGIN.origin
		}
	}
});
