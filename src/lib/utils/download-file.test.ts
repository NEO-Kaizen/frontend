import { afterEach, describe, expect, it, vi } from 'vitest';
import { triggerBlobDownload } from './download-file';

describe('triggerBlobDownload', () => {
	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it('clica num link temporário com o nome do arquivo e libera a URL depois', () => {
		vi.useFakeTimers();
		const createObjectURL = vi.fn(() => 'blob:fake-url');
		const revokeObjectURL = vi.fn();
		vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });

		const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

		const blob = new Blob(['a;b'], { type: 'text/csv' });
		triggerBlobDownload(blob, 'relatorio.csv');

		expect(createObjectURL).toHaveBeenCalledWith(blob);
		expect(click).toHaveBeenCalledOnce();
		const clicked = click.mock.contexts[0] as HTMLAnchorElement;
		expect(clicked.download).toBe('relatorio.csv');
		expect(clicked.getAttribute('href')).toBe('blob:fake-url');
		expect(document.querySelector('a[download]')).toBeNull();
		expect(revokeObjectURL).not.toHaveBeenCalled();

		vi.runAllTimers();
		expect(revokeObjectURL).toHaveBeenCalledWith('blob:fake-url');
	});
});
