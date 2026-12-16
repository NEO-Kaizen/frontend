import { CONVERSATION_EXTENSION_MIME } from '$lib/constants/conversation-files';

export function resolveConversationFileMime(file: { name: string; type: string }): string {
	const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
	return file.type || CONVERSATION_EXTENSION_MIME[extension] || '';
}

export function normalizeConversationFile(file: File): File {
	const mimeType = resolveConversationFileMime(file);

	if (file.type || !mimeType) return file;

	return new File([file], file.name, { type: mimeType });
}
