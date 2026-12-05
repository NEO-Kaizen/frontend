import { afterEach, describe, expect, it, vi } from 'vitest';

const { env } = vi.hoisted(() => ({
	env: { PUBLIC_API_URL: 'http://api.test' } as Record<string, string | undefined>
}));

vi.mock('$env/dynamic/public', () => ({ env }));

const { buildAttachmentViewUrl, withDisposition } = await import('./attachment-url');

describe('withDisposition', () => {
	it('acrescenta a disposition com ? em URL sem query', () => {
		expect(withDisposition('/requests/P/attachments/a1', 'inline')).toBe(
			'/requests/P/attachments/a1?disposition=inline'
		);
	});

	it('acrescenta a disposition com & em URL com query', () => {
		expect(withDisposition('/requests/P/attachments/a1?version=2', 'attachment')).toBe(
			'/requests/P/attachments/a1?version=2&disposition=attachment'
		);
	});
});

describe('buildAttachmentViewUrl', () => {
	afterEach(() => {
		env.PUBLIC_API_URL = 'http://api.test';
	});

	it('URL da API recebe o prefixo e disposition=inline', () => {
		expect(buildAttachmentViewUrl('/requests/P/attachments/a1')).toBe(
			'http://api.test/requests/P/attachments/a1?disposition=inline'
		);
	});

	it('URL fora da API (mocks) fica como está', () => {
		expect(buildAttachmentViewUrl('/mocks/anexo.pdf')).toBe('/mocks/anexo.pdf');
	});

	it('URL absoluta fica como está', () => {
		expect(buildAttachmentViewUrl('https://cdn.test/anexo.pdf')).toBe('https://cdn.test/anexo.pdf');
	});

	it('sem PUBLIC_API_URL, a URL relativa só recebe a disposition', () => {
		env.PUBLIC_API_URL = '';
		expect(buildAttachmentViewUrl('/requests/P/attachments/a1')).toBe(
			'/requests/P/attachments/a1?disposition=inline'
		);
	});
});
