// Origem do mock de API da suíte RF16 (#271). É independente de `E2E_API_URL`
// para não disputar a porta do backend real usado pelas demais suítes E2E.
export const E2E_MOCK_API_URL = process.env.E2E_MOCK_API_URL ?? 'http://localhost:43171';
