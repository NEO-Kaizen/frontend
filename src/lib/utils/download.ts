// Dispara o download de um Blob no navegador. A URL temporária é revogada
// depois que o navegador inicia o download (a chamada `click` é síncrona).
export function downloadBlob(blob: Blob, filename: string): void {
	const objectUrl = URL.createObjectURL(blob);
	const anchor = document.createElement('a');

	anchor.href = objectUrl;
	anchor.download = filename;
	anchor.hidden = true;
	document.body.append(anchor);
	anchor.click();
	anchor.remove();

	setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
}
