import {
	CONVERSATION_FORMATS_LABEL,
	CONVERSATION_MAX_ATTACHMENTS,
	CONVERSATION_MESSAGE_MAX_BYTES,
	conversationAttachmentMaxBytes,
	isConversationAttachmentAllowed,
	resolveConversationFileMime
} from '$lib/utils/conversation-files';

// O backend também valida extensão, MIME e assinatura. Aqui validamos o que o
// navegador expõe antes do upload, para evitar uma ida à API com arquivo
// claramente inválido.
export interface ConversationAttachmentSelection {
	valid: File[];
	rejected: { file: File; message: string }[];
}

export function validateConversationAttachmentFile(file: File): string | null {
	const mimeType = resolveConversationFileMime(file);

	if (file.size === 0) {
		return 'O arquivo está vazio.';
	}

	if (!isConversationAttachmentAllowed(mimeType, file.name)) {
		return `Formato não permitido. Envie ${CONVERSATION_FORMATS_LABEL}.`;
	}

	const maxBytes = conversationAttachmentMaxBytes(mimeType);

	if (file.size > maxBytes) {
		const limitMb = Math.round(maxBytes / (1024 * 1024));
		return `O arquivo excede o limite de ${limitMb} MB para este formato.`;
	}

	return null;
}

export interface ConversationAttachmentSelectionOptions {
	alreadySelected?: readonly File[];
	existingCount?: number;
	existingBytes?: number;
}

export function validateConversationAttachmentSelection(
	files: readonly File[],
	options: ConversationAttachmentSelectionOptions = {}
): ConversationAttachmentSelection {
	const valid: File[] = [];
	const rejected: { file: File; message: string }[] = [];
	const selected = [...(options.alreadySelected ?? [])];
	let count = options.existingCount ?? selected.length;
	let totalBytes =
		options.existingBytes ?? selected.reduce((sum, candidate) => sum + candidate.size, 0);

	for (const file of files) {
		if (count >= CONVERSATION_MAX_ATTACHMENTS) {
			rejected.push({
				file,
				message: `Envie no máximo ${CONVERSATION_MAX_ATTACHMENTS} anexos por Mensagem.`
			});
			continue;
		}

		const fileError = validateConversationAttachmentFile(file);

		if (fileError) {
			rejected.push({ file, message: fileError });
			continue;
		}

		if (totalBytes + file.size > CONVERSATION_MESSAGE_MAX_BYTES) {
			rejected.push({
				file,
				message: 'A Mensagem excede o limite de 50 MB somando os anexos.'
			});
			continue;
		}

		selected.push(file);
		count += 1;
		totalBytes += file.size;
		valid.push(file);
	}

	return { valid, rejected };
}
