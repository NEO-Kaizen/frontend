import { defineConfig, devices } from '@playwright/test';

// Suíte RF23 (#346/#347): mock de API próprio e relógio controlado, sem
// depender do backend. Portas dedicadas para não disputar com as demais suítes.
const frontendPort = Number(process.env.E2E_RF23_FRONTEND_PORT ?? 5199);
const apiPort = Number(process.env.E2E_RF23_API_PORT ?? 43172);
const frontendOrigin = `http://localhost:${frontendPort}`;
const apiOrigin = `http://localhost:${apiPort}`;

export default defineConfig({
	testDir: './tests/e2e',
	testMatch: '**/session-idle.spec.ts',
	fullyParallel: false,
	forbidOnly: !!process.env.CI,
	retries: 0,
	workers: 1,
	timeout: 60_000,
	expect: { timeout: 5_000 },
	reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/rf23' }]],
	outputDir: 'test-results/rf23',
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
