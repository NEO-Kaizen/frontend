const REVOKE_OBJECT_URL_DELAY_MS = 10_000;

// Dispara o download de um Blob pelo navegador (âncora temporária).
export function startDownload(blob: Blob, filename: string): void {
	const objectUrl = URL.createObjectURL(blob);
	const anchor = document.createElement('a');
	anchor.href = objectUrl;
	anchor.download = filename;
	anchor.hidden = true;
	document.body.append(anchor);
	anchor.click();
	anchor.remove();
	// Revogar logo após o clique pode cancelar o download em alguns navegadores;
	// a URL fica válida por alguns segundos antes de liberar a memória.
	setTimeout(() => URL.revokeObjectURL(objectUrl), REVOKE_OBJECT_URL_DELAY_MS);
}

// Nome do arquivo a partir do `Content-Disposition` (RFC 6266): prefere o
// `filename*` UTF-8 (preserva acentos) e cai para o `filename` ASCII.
export function readDownloadFilename(response: Response, fallback: string): string {
	const disposition = response.headers.get('content-disposition');
	if (!disposition) return fallback;

	const encoded = disposition.match(/filename\*\s*=\s*UTF-8''([^;]+)/i)?.[1];
	if (encoded) {
		try {
			return decodeURIComponent(encoded.trim());
		} catch {
			// `filename*` malformado: segue para o fallback ASCII.
		}
	}

	return disposition.match(/filename\s*=\s*"([^"]+)"/i)?.[1] ?? fallback;
}

// Conteúdo de texto de um Blob. Usa FileReader em vez de `blob.text()`, que o
// jsdom dos testes não implementa.
export function readBlobAsText(blob: Blob): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result));
		reader.onerror = () => reject(reader.error);
		reader.readAsText(blob);
	});
}

export function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
