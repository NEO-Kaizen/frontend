import { defineConfig } from '@inlang/paraglide-js';

export default defineConfig({
	// O diretório fica dentro de `$lib` para que os imports usem `$lib/paraglide/*`.
	outdir: './src/lib/paraglide',
	// Sem prefixo de locale na URL: cookie -> Accept-Language -> pt-BR.
	strategy: ['cookie', 'preferredLanguage', 'baseLocale'],
	// Mantém os atributos do cookie iguais aos gravados no SSR (hooks.server),
	// para o `setLocale` do cliente não regravar com 400 dias e sem atributos.
	cookieMaxAge: 60 * 60 * 24 * 365,
	cookieSameSite: 'lax',
	cookieSecure: 'auto',
	// Arquivos e declarações físicos mantêm o `svelte-check` funcionando.
	outputStructure: 'message-modules',
	emitTsDeclarations: true
});
