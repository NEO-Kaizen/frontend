import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/environment', () => ({ browser: true }));

const STORAGE_KEY = 'maat:theme';

async function loadThemeState() {
	vi.resetModules();
	return import('./theme.svelte');
}

beforeEach(() => {
	localStorage.clear();
	document.documentElement.removeAttribute('data-theme');
});

describe('theme state — preferência do usuário', () => {
	it('inicia com o tema salvo no localStorage', async () => {
		localStorage.setItem(STORAGE_KEY, 'dark');

		const theme = await loadThemeState();

		expect(theme.getThemeMode()).toBe('dark');
	});

	it('persiste e aplica o tema ao alternar', async () => {
		const theme = await loadThemeState();

		theme.setThemeMode('dark');

		expect(theme.getThemeMode()).toBe('dark');
		expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
		expect(localStorage.getItem(STORAGE_KEY)).toBe('dark');

		theme.toggleTheme();

		expect(theme.getThemeMode()).toBe('light');
		expect(document.documentElement).toHaveAttribute('data-theme', 'light');
		expect(localStorage.getItem(STORAGE_KEY)).toBe('light');
	});
});

describe('theme state — preview de paleta', () => {
	it('aplica o preview sem alterar a preferência persistida e restaura ao final', async () => {
		localStorage.setItem(STORAGE_KEY, 'dark');
		const theme = await loadThemeState();

		theme.previewThemeMode('light');

		expect(document.documentElement).toHaveAttribute('data-theme', 'light');
		expect(theme.getThemeMode()).toBe('dark');
		expect(localStorage.getItem(STORAGE_KEY)).toBe('dark');

		theme.endPreviewTheme();

		expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
		expect(theme.getThemeMode()).toBe('dark');
		expect(localStorage.getItem(STORAGE_KEY)).toBe('dark');
	});

	it('preferência alterada pelo controle da sidebar prevalece sobre o preview', async () => {
		const theme = await loadThemeState();

		theme.previewThemeMode('dark');
		theme.setThemeMode('dark');
		theme.endPreviewTheme();

		expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
		expect(theme.getThemeMode()).toBe('dark');
		expect(localStorage.getItem(STORAGE_KEY)).toBe('dark');
	});
});
