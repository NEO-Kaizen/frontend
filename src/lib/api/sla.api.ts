import { apiClient } from './client';
import type { PauseSlaPayload, ResumeSlaPayload } from '$lib/types/sla';

// Contrato S3-04/RF14. Respostas cruas — a validação do payload fica no service.

const REQUESTS_PATH = '/requests';

function slaPath(protocol: string): string {
	return `${REQUESTS_PATH}/${encodeURIComponent(protocol)}/sla`;
}

export async function getSlaState(protocol: string, fetchImpl?: typeof fetch): Promise<unknown> {
	return apiClient<unknown>(slaPath(protocol), {}, fetchImpl);
}

export async function pauseSla(
	protocol: string,
	payload: PauseSlaPayload,
	fetchImpl?: typeof fetch
): Promise<unknown> {
	return apiClient<unknown>(
		`${slaPath(protocol)}/pause`,
		{
			method: 'POST',
			body: JSON.stringify(payload)
		},
		fetchImpl
	);
}

export async function resumeSla(
	protocol: string,
	payload: ResumeSlaPayload,
	fetchImpl?: typeof fetch
): Promise<unknown> {
	return apiClient<unknown>(
		`${slaPath(protocol)}/resume`,
		{
			method: 'POST',
			body: JSON.stringify(payload)
		},
		fetchImpl
	);
}
