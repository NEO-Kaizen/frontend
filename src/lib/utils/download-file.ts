export function triggerBlobDownload(blob: Blob, fileName: string): void {
	const url = URL.createObjectURL(blob);
	const anchor = document.createElement('a');

	anchor.href = url;
	anchor.download = fileName;
	anchor.hidden = true;
	document.body.append(anchor);
	anchor.click();
	anchor.remove();

	// Mantém a URL válida até o navegador efetivamente iniciar o download.
	window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
