import { defineConfig, devices } from '@playwright/test';
import {
	E2E_FRONTEND_ORIGIN,
	E2E_FRONTEND_PORT,
	E2E_MOCK_API_ORIGIN
} from './tests/e2e/support/mock-api';

const port = E2E_FRONTEND_PORT;
const host = E2E_MOCK_API_ORIGIN.hostname;

// Suíte #414: mock HTTP próprio (inclusive /auth/me e /profiles com
// `request:sla_pause`, como no backend real) em porta dedicada, no mesmo
// padrão da suíte RF16. O spec sobe o servidor mock em beforeAll.
export default defineConfig({
	testDir: './tests/e2e',
	testMatch: '**/users-authority.spec.ts',
	fullyParallel: false,
	forbidOnly: !!process.env.CI,
	retries: 0,
	workers: 1,
	timeout: 60_000,
	expect: { timeout: 5_000 },
	reporter: [['list']],
	outputDir: 'test-results/users-authority',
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
			PUBLIC_MOCKS_ENABLED: 'false'
		}
	}
});
