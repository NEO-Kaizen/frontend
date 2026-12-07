# Shell de Navegação (Sidebar + Top Bar)

## 1. Objetivo

Este documento registra a substituição do antigo `Header` por uma barra lateral fixa
(`AppSidebar`) e uma barra superior (`AppTopBar`), conforme a referência de UX/UI do
portal (protótipo `prototipo uiux.png`).

A mudança vale para **todas as rotas**, com uma única exceção: a tela de login não
exibe a barra lateral.

---

## 2. O que mudou

| Antes                                                | Depois                                                        |
| ---------------------------------------------------- | ------------------------------------------------------------- |
| Um `Header` horizontal com logo, busca, ações e menu | `AppShell` compondo `AppSidebar` + `AppTopBar` + conteúdo     |
| Navegação em barra horizontal abaixo do topo         | Navegação vertical na barra lateral                           |
| `Header` renderizado em cada grupo de rotas          | `AppShell` renderizado uma vez no layout raiz                 |
| `src/lib/components/Header.svelte`                   | Removido (sem uso após a migração)                            |
| Layout centralizado com padding no `.app-root`       | Layout full-bleed; centralização fica no `.content-container` |

A tela de login (`/login`) mantém o top bar, mas **sem a barra lateral**.

---

## 3. Arquitetura da solução

```text
src/routes/+layout.svelte
└── AppShell
    ├── AppSidebar   (oculto em /login)
    ├── AppTopBar
    └── conteúdo da rota (children)
        ├── (public)/+layout.svelte → página + Footer
        ├── (app)/+layout.svelte    → página
        └── (admin)/+layout.svelte  → página + Footer
```

### Componentes

| Componente   | Arquivo                                       | Responsabilidade                                                              |
| ------------ | --------------------------------------------- | ----------------------------------------------------------------------------- |
| `AppShell`   | `src/lib/components/layout/AppShell.svelte`   | Compõe a estrutura, controla o menu mobile e a exceção do login               |
| `AppSidebar` | `src/lib/components/layout/AppSidebar.svelte` | Logo, navegação por permissões, item ativo, logout e comportamento off-canvas |
| `AppTopBar`  | `src/lib/components/layout/AppTopBar.svelte`  | Busca, ações, tema, idioma e perfil/“Acessar”                                 |

O shell fica no layout raiz para garantir a mesma estrutura em todas as rotas e
evitar duplicação nos grupos `(public)`, `(app)` e `(admin)`.

---

## 4. Comportamento

### 4.1 Barra lateral

Itens exibidos conforme as chaves efetivas da sessão (`has`/`hasAny`):

| Item               | Chave exigida                      | Destino              |
| ------------------ | ---------------------------------- | -------------------- |
| Portal             | — (somente visitante)              | `/`                  |
| Nova Solicitação   | `request:create`                   | `/solicitacao`       |
| Acompanhamento     | `request:track`                    | `/acompanhar`        |
| Fila Centralizada  | `queue:read`                       | `/fila`              |
| Painel Gerencial   | `reports:read`                     | `/dashboard`         |
| Histórico de Logs  | `audit:read`                       | `/historico-de-logs` |
| Gerenciar Usuários | `user:read` ou `profile:read`      | `/usuarios`          |
| Configurações      | qualquer chave de acesso ao portal | `/configuracoes`     |
| Sair               | Usuários autenticados              | Encerra a sessão     |

Observações:

- Os itens `Painel Gerencial`, `Gerenciar Usuários` e `Configurações` não aparecem
  no protótipo, mas foram mantidos para não remover acesso existente.
- No desktop, o botão de recolher/expandir fica no cabeçalho da própria sidebar (não
  mais ao lado da busca no top bar). Recolhida, a sidebar vira uma faixa de 76px no
  canto superior esquerdo e o botão de expandir permanece nesse ponto; o logo e os
  rótulos dos itens ficam ocultos (ficam os ícones, com `title` e `aria-label` para
  leitura).
- O item ativo usa `aria-current="page"` e destaque visual. Usuário autenticado
  volta para a home calculada por `getHomePath()` (fila, dashboard, usuários,
  logs, configurações, acompanhamento) pelo logo da marca quando a sidebar está
  expandida; o item `Portal` fica restrito a visitantes para não duplicar o item
  ativo.
- O logout limpa o rascunho de solicitação, encerra a sessão e redireciona para `/login`.

### 4.2 Barra superior

- Busca:
  - com `queue:read` → navega para `/fila?search=...`;
  - sem fila, mas com `request:track` → consulta a API e abre o protocolo ou a tela de
    acompanhamento;
  - sem nenhuma das duas chaves (e autenticado) → a busca é ocultada.
- Toggle de tema claro/escuro (oculto na tela de configurações, como antes).
- Seletor de idioma (pt-BR / en-US) com ícone `language`. O SSR resolve o locale
  pelo cookie `PARAGLIDE_LOCALE` ou `Accept-Language`, grava o resultado no cookie
  e o cliente parte do mesmo idioma (sem flash na hidratação). O seletor só aceita
  os valores de `locales`.
- Bloco do usuário (nome, perfil e avatar) com link para `/perfil`.
- Usuário não autenticado vê o botão “Acessar”.
- Notificações usam o RF20 (sino, Centro e SSE); a ajuda permanece um placeholder
  desabilitado (“em breve”).

### 4.3 Exceção: login

`AppShell` compara `page.url.pathname` com `/login` e, nessa rota:

- não renderiza `AppSidebar`;
- não renderiza o botão de menu no top bar (`showMenu={false}`);
- o conteúdo ocupa toda a largura disponível.

---

## 5. Responsividade e acessibilidade

- A barra lateral tem 248px expandida e 76px recolhida, usando `position: sticky` no
  desktop; a transição de largura respeita `prefers-reduced-motion`.
- Até 1024px, a barra lateral vira off-canvas:
  - abre pelo botão de menu no top bar;
  - fecha ao clicar em um item, no backdrop ou pressionar `Esc`;
  - fica com `visibility: hidden` quando fechada, removendo os links da ordem de foco.
- Navegação usa `aside` + `nav` com rótulos acessíveis; o backdrop é um `<button>`.
- Estados de foco visível foram preservados nos itens e ações.
- `prefers-reduced-motion` desativa a transição da sidebar.

---

## 6. Ajustes de layout

- `src/lib/styles/global.css`:
  - `.app-root` deixou de centralizar e de aplicar padding/gap; agora é apenas o
    wrapper de altura total com o fundo do tema;
  - `.content-container` passou a centralizar com `margin-inline: auto` e a aplicar
    `padding: var(--spacing-lg) var(--spacing-md)`.
- `src/routes/(public)/login/+page.svelte`: o wrapper do login passou a usar `flex: 1`
  para ocupar a área de conteúdo do shell.
- `src/lib/types/icons.ts`: adicionados `menu`, `notifications`, `help`, `panelOpen` e
  `panelClose`.

---

## 7. Arquivos alterados

Criados:

- `src/lib/components/layout/AppShell.svelte`
- `src/lib/components/layout/AppSidebar.svelte`
- `src/lib/components/layout/AppTopBar.svelte`

Alterados:

- `src/routes/+layout.svelte`
- `src/routes/(public)/+layout.svelte`
- `src/routes/(app)/+layout.svelte`
- `src/routes/(admin)/+layout.svelte`
- `src/routes/(public)/login/+page.svelte`
- `src/lib/styles/global.css`
- `src/lib/types/icons.ts`
- `src/lib/services/access.service.ts` (navegação e home por permissões)
- `src/routes/(admin)/fila/[protocolo]/components/SpecTabs.svelte` (abas por chave/custódia)
- `src/lib/components/NotificationCenter.svelte` (destino interno x público por `request:read`)

Removido:

- `src/lib/components/Header.svelte`

---

## 8. Validação

Executado com Node 24 (exigência do projeto):

```bash
npm run lint
npm run check
npm test
npm run build
```

Resultado: lint sem erros, `vitest` com 101 testes passando, build concluído e
`svelte-check` com 0 erros e 0 warnings. A navegação por permissões também foi
exercitada com os usuários fictícios do mock (sidebar, guards, exportação, abas e
notificações).

---

## 9. Como evoluir

- Novos itens de navegação devem ser adicionados em `AppSidebar.svelte`, seguindo o
  mesmo padrão de `NavItem` (`name`, `icon`, `href` via `resolve()` e regra de
  permissão com `has`/`hasAny`).
- Ações globais (busca, notificações, ajuda, perfil) pertencem ao `AppTopBar`.
- Se uma nova rota não deve exibir a barra lateral, estenda a condição `showSidebar`
  no `AppShell` (mantendo a regra em um único lugar).
