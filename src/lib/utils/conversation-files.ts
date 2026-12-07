// Regras de arquivo da Conversa: allowlist, limites e normalização do MIME.
// Vivem em `utils/` (e não em `types/`) para manter o contrato só com tipos.
export const CONVERSATION_MAX_ATTACHMENTS = 5;
export const CONVERSATION_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;
export const CONVERSATION_IMAGE_MAX_BYTES = 30 * 1024 * 1024;
export const CONVERSATION_MESSAGE_MAX_BYTES = 50 * 1024 * 1024;
export const CONVERSATION_REQUEST_MAX_ATTACHMENTS = 50;

// Allowlist do backend: extensão e MIME. O backend também confere a assinatura
// do conteúdo; o frontend valida o que dá para validar antes de enviar.
export const CONVERSATION_IMAGE_MIME_TYPES = [
	'image/png',
	'image/jpeg',
	'image/webp',
	'image/gif'
] as const;

export const CONVERSATION_DOCUMENT_MIME_TYPES = [
	'application/pdf',
	'application/msword',
	'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
	'application/vnd.oasis.opendocument.text',
	'application/rtf',
	'text/rtf',
	'application/vnd.ms-excel',
	'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
	'text/csv',
	'application/csv',
	'application/vnd.oasis.opendocument.spreadsheet',
	'application/vnd.ms-powerpoint',
	'application/vnd.openxmlformats-officedocument.presentationml.presentation'
] as const;

export const CONVERSATION_EXTENSION_MIME: Readonly<Record<string, string>> = {
	pdf: 'application/pdf',
	doc: 'application/msword',
	docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
	odt: 'application/vnd.oasis.opendocument.text',
	rtf: 'application/rtf',
	xls: 'application/vnd.ms-excel',
	xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
	csv: 'text/csv',
	ods: 'application/vnd.oasis.opendocument.spreadsheet',
	ppt: 'application/vnd.ms-powerpoint',
	pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
	png: 'image/png',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	webp: 'image/webp',
	gif: 'image/gif'
};

export const CONVERSATION_ALLOWED_EXTENSIONS = Object.keys(
	CONVERSATION_EXTENSION_MIME
) as (keyof typeof CONVERSATION_EXTENSION_MIME)[];

export const CONVERSATION_ACCEPT_ATTRIBUTE = CONVERSATION_ALLOWED_EXTENSIONS.map(
	(extension) => `.${extension}`
).join(',');

export const CONVERSATION_FORMATS_LABEL =
	'PDF, DOC, DOCX, ODT, RTF, XLS, XLSX, CSV, ODS, PPT, PPTX, PNG, JPG, JPEG, WEBP ou GIF';

export function resolveConversationFileMime(file: { name: string; type: string }): string {
	const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
	return file.type || CONVERSATION_EXTENSION_MIME[extension] || '';
}

export function isConversationImage(mimeType: string): boolean {
	return (CONVERSATION_IMAGE_MIME_TYPES as readonly string[]).includes(mimeType);
}

export function isConversationDocument(mimeType: string): boolean {
	return (CONVERSATION_DOCUMENT_MIME_TYPES as readonly string[]).includes(mimeType);
}

export function isConversationAttachmentAllowed(mimeType: string, fileName: string): boolean {
	const extension = fileName.split('.').pop()?.toLowerCase() ?? '';
	const extensionMime = CONVERSATION_EXTENSION_MIME[extension];

	if (!extensionMime) return false;
	if (mimeType && mimeType !== extensionMime) {
		const aliases: Record<string, readonly string[]> = {
			'image/jpeg': ['image/jpg'],
			'application/rtf': ['text/rtf'],
			'text/csv': ['application/csv']
		};

		if (!aliases[extensionMime]?.includes(mimeType)) return false;
	}

	return isConversationImage(extensionMime) || isConversationDocument(extensionMime);
}

export function normalizeConversationFile(file: File): File {
	const mimeType = resolveConversationFileMime(file);

	if (file.type || !mimeType) return file;

	return new File([file], file.name, { type: mimeType });
}

export function conversationAttachmentMaxBytes(mimeType: string): number {
	return isConversationImage(mimeType)
		? CONVERSATION_IMAGE_MAX_BYTES
		: CONVERSATION_DOCUMENT_MAX_BYTES;
}
