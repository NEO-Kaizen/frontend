import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_FRONTEND_PORT ?? 5173);
const apiUrl = process.env.E2E_API_URL ?? 'http://localhost:3000';

export default defineConfig({
	testDir: './tests/e2e',
	// RF16 (#271), RF10 (#367), RF23 (#346/#347), RF15 (#373) e #418 têm mocks
	// de API e portas próprias e rodam respectivamente via
	// playwright.rf16.config.ts, playwright.sla-policy.config.ts,
	// playwright.rf23.config.ts, playwright.rf15.config.ts e
	// playwright.duplicate-triage.config.ts.
	testIgnore: [
		'**/tracking-duplicates.spec.ts',
		'**/sla-policy.spec.ts',
		'**/session-idle.spec.ts',
		'**/users-authority.spec.ts',
		'**/sla-report.spec.ts',
		'**/duplicate-triage.spec.ts'
	],
	fullyParallel: false,
	forbidOnly: !!process.env.CI,
	retries: 0,
	workers: 1,
	timeout: 60_000,
	expect: { timeout: 5_000 },
	reporter: [['list'], ['html', { open: 'never' }]],
	outputDir: 'test-results',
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
		env: {
			...process.env,
			PUBLIC_API_URL: apiUrl,
			// A suíte padrão exercita a API real (E2E_API_URL); mocks internos de dev ficariam ligados.
			PUBLIC_MOCKS_ENABLED: 'false'
		}
	}
});
