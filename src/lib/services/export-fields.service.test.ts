import { describe, expect, it } from 'vitest';
import { getVisibleExportFields } from './export-fields.service';

describe('export-fields', () => {
	it('oculta campos sensíveis de logs para perfis sem capacidade administrativa', () => {
		const visibleKeys = getVisibleExportFields('audit_logs', false).map((field) => field.key);

		expect(visibleKeys).toContain('actor_name');
		expect(visibleKeys).not.toContain('ip_address');
		expect(visibleKeys).not.toContain('previous_value');
	});

	it('mostra campos sensíveis de logs para perfis com capacidade administrativa', () => {
		const visibleKeys = getVisibleExportFields('audit_logs', true).map((field) => field.key);

		expect(visibleKeys).toContain('ip_address');
		expect(visibleKeys).toContain('previous_value');
	});

	it('não marca campos da fila como sensíveis', () => {
		const allKeys = getVisibleExportFields('queue', false).map((field) => field.key);
		const allAdminKeys = getVisibleExportFields('queue', true).map((field) => field.key);

		expect(allKeys).toEqual(allAdminKeys);
	});
});
