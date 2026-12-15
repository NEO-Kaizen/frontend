import { defineConfig, devices } from '@playwright/test';

// Suíte RF15 (#373): relatório de SLA e gargalos com mock de API próprio, sem
// depender do backend. Portas dedicadas para não disputar com as demais suítes.
const frontendPort = Number(process.env.E2E_RF15_FRONTEND_PORT ?? 5198);
const apiPort = Number(process.env.E2E_RF15_API_PORT ?? 43173);
const frontendOrigin = `http://localhost:${frontendPort}`;
const apiOrigin = `http://localhost:${apiPort}`;

export default defineConfig({
	testDir: './tests/e2e',
	testMatch: '**/sla-report.spec.ts',
	fullyParallel: false,
	forbidOnly: !!process.env.CI,
	retries: 0,
	workers: 1,
	timeout: 60_000,
	expect: { timeout: 5_000 },
	reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/rf15' }]],
	outputDir: 'test-results/rf15',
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
		// Sem isto, os mocks internos de dev interceptam as chamadas do mock HTTP da suíte.
		env: { ...process.env, PUBLIC_API_URL: apiOrigin, PUBLIC_MOCKS_ENABLED: 'false' }
	}
});
