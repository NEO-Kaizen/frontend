// Origem do mock de API da suíte RF16 (#271). É independente de `E2E_API_URL`
// para não disputar a porta do backend real usado pelas demais suítes E2E.
const configuredApiUrl = process.env.E2E_MOCK_API_URL ?? 'http://localhost:43171';

function parseMockApiOrigin(value: string): URL {
	try {
		return new URL(value);
	} catch {
		throw new Error(
			`Use E2E_MOCK_API_URL com localhost/127.0.0.1 e porta explícita (atual: ${value}).`
		);
	}
}

export const E2E_MOCK_API_ORIGIN = parseMockApiOrigin(configuredApiUrl);

if (
	!['localhost', '127.0.0.1'].includes(E2E_MOCK_API_ORIGIN.hostname) ||
	!E2E_MOCK_API_ORIGIN.port
) {
	throw new Error(
		`Use E2E_MOCK_API_URL com localhost/127.0.0.1 e porta explícita (atual: ${configuredApiUrl}).`
	);
}

export const E2E_MOCK_API_URL = E2E_MOCK_API_ORIGIN.origin;

export const E2E_FRONTEND_PORT = Number(process.env.E2E_FRONTEND_PORT ?? 5173);

if (!Number.isInteger(E2E_FRONTEND_PORT) || E2E_FRONTEND_PORT <= 0) {
	throw new Error(
		`Use E2E_FRONTEND_PORT com uma porta válida (atual: ${process.env.E2E_FRONTEND_PORT}).`
	);
}

// O app usa o mesmo host do mock para manter o cookie de sessão same-site.
export const E2E_FRONTEND_ORIGIN = `http://${E2E_MOCK_API_ORIGIN.hostname}:${E2E_FRONTEND_PORT}`;
