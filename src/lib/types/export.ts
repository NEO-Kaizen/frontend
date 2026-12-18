import type { QueueFilterQuery } from './queue';

// Contrato de exportação em Excel (backend/docs/rules/export.md e OpenAPI em backend/src/docs).
// Os nomes dos campos espelham o whitelist do backend (`exportPolicy.ts`).
export type ExportResource = 'queue' | 'audit_logs';

export interface ExportFieldDefinition {
	key: string;
	label: string;
	/** Campo sensível: exportado apenas para perfis com a capacidade administrativa. */
	sensitive?: boolean;
}

export interface ExportFilterOption {
	value: string;
	label: string;
}

// Descreve um filtro do formulário de exportação. `key` é a chave enviada
// como query param (ex.: `status`, `actorId`).
export interface ExportFilterField {
	key: string;
	label: string;
	kind: 'text' | 'select' | 'date';
	placeholder?: string;
	maxlength?: number;
	options?: readonly ExportFilterOption[];
}

// Seleção feita no modal e repassada para a página montar a query do recurso.
export interface ExportSelection {
	filters: Record<string, string>;
	fields: string[];
	presetId?: number;
}

export interface ExportDownload {
	blob: Blob;
	filename: string;
}

// `filters` é um record JSON validado pelo schema do recurso no backend; aqui
// só lemos as chaves conhecidas de cada recurso para reidratar o formulário.
export interface ExportPresetConfig {
	filters?: Record<string, unknown>;
	fields?: string[];
}

export interface ExportPreset {
	id: number;
	resource: ExportResource;
	name: string;
	config: ExportPresetConfig;
	createdAt: string;
	updatedAt: string;
}

export interface CreateExportPresetInput {
	resource: ExportResource;
	name: string;
	config: ExportPresetConfig;
}

// A exportação XLSX da fila aceita os mesmos filtros da tela (`QueueFilterQuery`)
// e acrescenta seleção de campos e preset.
export interface QueueExportQuery extends QueueFilterQuery {
	fields?: string[];
	presetId?: number;
}

export interface AuditLogExportQuery {
	entityType?: string;
	actorId?: number;
	from?: string;
	to?: string;
	user?: string;
	actionType?: string;
	search?: string;
	order?: 'asc' | 'desc';
	fields?: string[];
	presetId?: number;
}
