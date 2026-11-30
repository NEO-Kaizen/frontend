import { defineConfig, devices } from '@playwright/test';
import { E2E_MOCK_API_URL } from './tests/e2e/support/mock-api';

const port = Number(process.env.E2E_FRONTEND_PORT ?? 5173);

// Suíte RF16 #271: usa um mock de API próprio (inclusive /auth/me no server
// load) em uma porta dedicada. Assim ela roda junto de backend real em
// E2E_API_URL sem EADDRINUSE.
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
		baseURL: `http://localhost:${port}`,
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure',
		...devices['Desktop Chrome']
	},
	webServer: {
		command: `npm run dev -- --host localhost --port ${port} --strictPort`,
		url: `http://localhost:${port}`,
		reuseExistingServer: false,
		timeout: 120_000,
		env: { ...process.env, PUBLIC_API_URL: E2E_MOCK_API_URL }
	}
});
