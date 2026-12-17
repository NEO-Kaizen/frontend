import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatBytes, readDownloadFilename, startDownload } from './download';

describe('formatBytes', () => {
	it.each([
		[0, '0 B'],
		[512, '512 B'],
		[1023, '1023 B'],
		[1024, '1.0 KB'],
		[2048, '2.0 KB'],
		[1048576, '1.0 MB'],
		[1_572_864, '1.5 MB']
	])('%i → %s', (bytes, expected) => {
		expect(formatBytes(bytes)).toBe(expected);
	});
});

describe('readDownloadFilename', () => {
	function responseWith(disposition: string | null): Response {
		return { headers: { get: () => disposition } } as unknown as Response;
	}

	it('sem Content-Disposition devolve o fallback', () => {
		expect(readDownloadFilename(responseWith(null), 'a.pdf')).toBe('a.pdf');
	});

	it('prefere o filename* UTF-8 (acentos preservados)', () => {
		const disposition = "attachment; filename*=UTF-8''relat%C3%B3rio.pdf";
		expect(readDownloadFilename(responseWith(disposition), 'fallback.pdf')).toBe('relatório.pdf');
	});

	it('usa o filename ASCII quando não há filename*', () => {
		const disposition = 'attachment; filename="relatorio.pdf"';
		expect(readDownloadFilename(responseWith(disposition), 'fallback.pdf')).toBe('relatorio.pdf');
	});

	it('filename* malformado cai para o fallback', () => {
		const disposition = "attachment; filename*=UTF-8''relat%ZZorio.pdf";
		expect(readDownloadFilename(responseWith(disposition), 'fallback.pdf')).toBe('fallback.pdf');
	});
});

describe('startDownload', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		URL.createObjectURL = vi.fn(() => 'blob:mock');
		URL.revokeObjectURL = vi.fn();
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it('dispara o clique numa âncora temporária com o nome do arquivo', () => {
		const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

		startDownload(new Blob(['arquivo']), 'relatorio.pdf');

		const anchor = click.mock.instances[0] as HTMLAnchorElement;
		expect(URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
		expect(click).toHaveBeenCalledTimes(1);
		expect(anchor).toBeInstanceOf(HTMLAnchorElement);
		expect(anchor.download).toBe('relatorio.pdf');
	});

	it('revoga o Object URL só depois de alguns segundos', () => {
		vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

		startDownload(new Blob(['arquivo']), 'a.pdf');

		expect(URL.revokeObjectURL).not.toHaveBeenCalled();
		vi.advanceTimersByTime(10_000);
		expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock');
	});
});
