export const PRESET_NAME_MAX_LENGTH = 80;

/** Validação de rascunho de preset feita na UI antes de chamar o service. */
export function validatePresetName(name: string): string | null {
	const trimmed = name.trim();

	if (!trimmed) return 'Informe um nome para o preset.';
	if (trimmed.length > PRESET_NAME_MAX_LENGTH) {
		return `O nome do preset deve ter no máximo ${PRESET_NAME_MAX_LENGTH} caracteres.`;
	}

	return null;
}

export function validatePresetDraft(input: {
	name: string;
	fields: readonly string[];
}): string | null {
	const nameError = validatePresetName(input.name);
	if (nameError) return nameError;
	if (input.fields.length === 0) return 'Selecione ao menos um campo para salvar o preset.';
	return null;
}

export function validateExportSelection(fields: readonly string[]): string | null {
	return fields.length === 0 ? 'Selecione ao menos um campo para exportar.' : null;
}
