import { defineConfig, devices } from '@playwright/test';
import {
	E2E_DUPLICATE_API_ORIGIN,
	E2E_DUPLICATE_FRONTEND_ORIGIN,
	E2E_DUPLICATE_FRONTEND_PORT
} from './tests/e2e/support/duplicate-triage';

// Suíte offline da #418 (Status 19 Duplicada como saída de Triagem): mock HTTP
// stateful próprio, sem backend real e em portas dedicadas.
export default defineConfig({
	testDir: './tests/e2e',
	testMatch: '**/duplicate-triage.spec.ts',
	fullyParallel: false,
	forbidOnly: !!process.env.CI,
	retries: 0,
	workers: 1,
	timeout: 60_000,
	expect: { timeout: 5_000 },
	reporter: [
		['list'],
		['html', { open: 'never', outputFolder: 'playwright-report/duplicate-triage' }]
	],
	outputDir: 'test-results/duplicate-triage',
	use: {
		baseURL: E2E_DUPLICATE_FRONTEND_ORIGIN,
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure',
		...devices['Desktop Chrome']
	},
	webServer: {
		command: `npm run dev -- --host ${E2E_DUPLICATE_API_ORIGIN.hostname} --port ${E2E_DUPLICATE_FRONTEND_PORT} --strictPort`,
		url: E2E_DUPLICATE_FRONTEND_ORIGIN,
		reuseExistingServer: false,
		timeout: 120_000,
		env: {
			...process.env,
			PUBLIC_API_URL: E2E_DUPLICATE_API_ORIGIN.origin,
			API_INTERNAL_URL: E2E_DUPLICATE_API_ORIGIN.origin,
			PUBLIC_MOCKS_ENABLED: 'false'
		}
	}
});
