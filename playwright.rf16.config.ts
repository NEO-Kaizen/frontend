import { defineConfig, devices } from '@playwright/test';
import {
	E2E_FRONTEND_ORIGIN,
	E2E_FRONTEND_PORT,
	E2E_MOCK_API_ORIGIN
} from './tests/e2e/support/mock-api';

const port = E2E_FRONTEND_PORT;
const host = E2E_MOCK_API_ORIGIN.hostname;

// Suíte RF16 #271: usa um mock de API próprio (inclusive /auth/me no server
// load) em uma porta dedicada. Assim ela roda junto de backend real em
// E2E_API_URL sem EADDRINUSE. O app sobe no mesmo host do mock para o cookie
// de sessão permanecer same-site (localhost e 127.0.0.1 são hosts diferentes).
export default defineConfig({
	testDir: './tests/e2e',
	testMatch: '**/tracking-duplicates.spec.ts',
	fullyParallel: false,
	forbidOnly: !!process.env.CI,
	retries: 0,
	workers: 1,
	timeout: 60_000,
	expect: { timeout: 5_000 },
	reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/rf16' }]],
	outputDir: 'test-results/rf16',
	use: {
		baseURL: E2E_FRONTEND_ORIGIN,
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure',
		...devices['Desktop Chrome']
	},
	webServer: {
		command: `npm run dev -- --host ${host} --port ${port} --strictPort`,
		url: E2E_FRONTEND_ORIGIN,
		reuseExistingServer: false,
		timeout: 120_000,
		env: {
			...process.env,
			PUBLIC_API_URL: E2E_MOCK_API_ORIGIN.origin,
			// Sem isto, os mocks internos de dev interceptam as chamadas do mock HTTP da suíte.
			PUBLIC_MOCKS_ENABLED: 'false'
		}
	}
});
