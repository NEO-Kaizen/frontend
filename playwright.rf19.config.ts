import { defineConfig, devices } from '@playwright/test';

// Suíte RF19: mock HTTP stateful de `/requests/draft` e portas dedicadas, sem
// depender do backend. Mantém o cookie de sessão same-site com o host do mock.
const frontendPort = Number(process.env.E2E_RF19_FRONTEND_PORT ?? 5198);
const apiPort = Number(process.env.E2E_RF19_API_PORT ?? 43174);
const frontendOrigin = `http://localhost:${frontendPort}`;
const apiOrigin = `http://localhost:${apiPort}`;

export default defineConfig({
	testDir: './tests/e2e',
	testMatch: '**/rascunho-retomavel.spec.ts',
	fullyParallel: false,
	forbidOnly: !!process.env.CI,
	retries: 0,
	workers: 1,
	timeout: 60_000,
	expect: { timeout: 5_000 },
	reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/rf19' }]],
	outputDir: 'test-results/rf19',
	use: {
		baseURL: frontendOrigin,
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure',
		...devices['Desktop Chrome']
	},
	webServer: {
		command: `npm run dev -- --host localhost --port ${frontendPort} --strictPort`,
		url: frontendOrigin,
		reuseExistingServer: false,
		timeout: 120_000,
		env: { ...process.env, PUBLIC_API_URL: apiOrigin, PUBLIC_MOCKS_ENABLED: 'false' }
	}
});
