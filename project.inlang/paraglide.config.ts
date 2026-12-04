import { defineConfig } from '@inlang/paraglide-js';

export default defineConfig({
	// O diretório fica dentro de `$lib` para que os imports usem `$lib/paraglide/*`.
	outdir: './src/lib/paraglide',
	// Sem prefixo de locale na URL: cookie -> Accept-Language -> pt-BR.
	strategy: ['cookie', 'preferredLanguage', 'baseLocale'],
	// Arquivos e declarações físicos mantêm o `svelte-check` funcionando.
	outputStructure: 'message-modules',
	emitTsDeclarations: true
});
