import { getExportFields } from '$lib/constants/export-fields';
import type { ExportFieldDefinition, ExportResource } from '$lib/types/export';

/**
 * Campos que o perfil pode exportar. Campos sensíveis são exclusivos de
 * perfis com a capacidade administrativa — a mesma regra aplicada no backend
 * (`resolveFields`).
 */
export function getVisibleExportFields(
	resource: ExportResource,
	canViewSensitiveFields: boolean
): readonly ExportFieldDefinition[] {
	return getExportFields(resource).filter((field) => !field.sensitive || canViewSensitiveFields);
}
