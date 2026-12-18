# Shell de Navegação (Sidebar)

## 1. Objetivo

Este documento registra a arquitetura atual do shell de navegação do MAAT, na
qual o `AppShell` compõe `AppSidebar` + conteúdo + botão de menu mobile. A antiga
barra superior foi substituída por uma **barra lateral única** (`AppSidebar`) que
concentra navegação e ações globais, conforme a referência de UX/UI da issue
#332 (Figma).

A mudança vale para **todas as rotas**, com uma única exceção: a tela de login não
exibe a barra lateral.

---

## 2. O que mudou

| Antes                                             | Depois                                                             |
| ------------------------------------------------- | ------------------------------------------------------------------ |
| `Header` horizontal com logo, busca, ações e menu | `AppSidebar` vertical com navegação e ações globais                |
| Top bar separado para busca, ações e perfil       | `AppShell` compondo `AppSidebar` + conteúdo + botão de menu mobile |
| Busca, notificações, tema e perfil no top bar     | Busca, notificações, tema, perfil e logout na barra lateral        |
| `Header` renderizado em cada grupo de rotas       | `AppShell` renderizado uma vez no layout raiz                      |
| `src/lib/components/Header.svelte`                | Removido (sem uso após a migração)                                 |
| `AppTopBar.svelte` e testes                       | Removidos (ações migradas para a `AppSidebar`)                     |
| Layout centralizado com padding no `.app-root`    | Layout full-bleed; centralização fica no `.content-container`      |

---

## 3. Arquitetura da solução

```text
src/routes/+layout.svelte
└── AppShell
    ├── AppSidebar          (oculto em /login)
    ├── NotificationCenter  (irmão da área principal, quando aberto)
    └── app-shell__main
        ├── botão de menu (mobile)
        └── conteúdo da rota (children)
            ├── (public)/+layout.svelte → página + Footer
            ├── (app)/+layout.svelte    → página
            └── (admin)/+layout.svelte  → página + Footer
```

### Componentes

| Componente           | Arquivo                                        | Responsabilidade                                                                                           |
| -------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `AppShell`           | `src/lib/components/layout/AppShell.svelte`    | Compõe a sidebar, o conteúdo, o botão de menu mobile e o `NotificationCenter`; controla a exceção do login |
| `AppSidebar`         | `src/lib/components/layout/AppSidebar.svelte`  | Navegação por permissões, busca, notificações, tema, perfil e logout; comportamento off-canvas             |
| `NotificationCenter` | `src/lib/components/NotificationCenter.svelte` | Painel de notificações renderizado pelo `AppShell` como irmão da área principal/sidebar                    |

O shell fica no layout raiz para garantir a mesma estrutura em todas as rotas e
evitar duplicação nos grupos `(public)`, `(app)` e `(admin)`.

---

## 4. Comportamento

### 4.1 Barra lateral

A `AppSidebar` concentra a navegação e as ações globais. A CTA **Nova Solicitação**
aparece como ação destacada, separada dos itens de navegação.

| Item / Ação        | Regra                                           | Destino / Efeito     |
| ------------------ | ----------------------------------------------- | -------------------- |
| Portal             | — (somente visitante)                           | `/`                  |
| Nova Solicitação   | visitante ou `request:create`                   | `/solicitacao`       |
| Acompanhamento     | `request:track`                                 | `/acompanhar`        |
| Fila Centralizada  | `queue:read`                                    | `/fila`              |
| Dashboard          | `reports:read`                                  | `/dashboard`         |
| Histórico de Logs  | `audit:read`                                    | `/historico-de-logs` |
| Gerenciar Usuários | `user:read` ou `profile:read`                   | `/usuarios`          |
| Configurações      | `PORTAL_ACCESS_KEYS` (qualquer chave de acesso) | `/configuracoes`     |
| Sair               | Usuários autenticados                           | Encerra a sessão     |

Observações:

- Os itens `Dashboard`, `Gerenciar Usuários` e `Configurações` não aparecem no
  protótipo, mas foram mantidos para não remover acesso existente.
- O item ativo usa `aria-current="page"` e destaque visual. Usuário autenticado
  volta para a home calculada por `getHomePath()` (fila, dashboard, usuários,
  logs, configurações, acompanhamento) pelo logo da marca; o item `Portal` fica
  restrito a visitantes para não duplicar o item ativo.
- A seção de rodapé agrupa as ações globais:
  - **Notificações** (usuários autenticados) via `NotificationBell`: o ícone e o
    rótulo formam um único botão, no mesmo padrão dos demais controles da
    sidebar; o painel `NotificationCenter` é controlado pelo `AppShell`;
  - **Tema claro/escuro** (disponível em todas as rotas, inclusive
    Configurações); a preferência é persistida em `localStorage` e o preview de
    paleta da tela de configurações não a substitui;
  - **Perfil** com nome, perfil e avatar, com link para `/perfil`, e **Sair** na
    mesma linha (botão de ícone com rótulo acessível), que limpa o rascunho de
    solicitação, encerra a sessão e redireciona para `/login`; o rodapé da
    sidebar não repete o copyright exibido pelo conteúdo.
- Visitantes veem o botão **Acesso Administrativo** apontando para `/login`.
- Os rótulos dos controles permanecem no DOM quando recolhidos, preservando o nome
  acessível dos links e botões.

### 4.2 Busca

A busca fica na barra lateral e é exibida quando o usuário é visitante ou possui
`queue:read` ou `request:track` (própria):

- com `queue:read` → navega para `/fila?search=...`;
- sem fila, mas com `request:track` → consulta a API e abre o protocolo ou a tela de
  acompanhamento (`/acompanhar?email=...`);
- visitantes usam o mesmo fluxo de consulta da API;
- enquanto busca, exibe feedback acessível (`role="status"`); em erro, exibe
  mensagem com opção de tentar novamente quando aplicável (`role="alert"`).

### 4.3 Notificações

- O sino (`NotificationBell`) fica no rodapé da `AppSidebar`, só aparece para
  usuários autenticados e expõe `aria-controls="notification-center"` quando o
  painel está aberto; ele também é a âncora do popover no desktop.
- O estado de abertura do `NotificationCenter` é de responsabilidade do `AppShell`,
  que o renderiza como **irmão** da área principal/sidebar, fora do `app-shell__main`,
  alternando entre modo não-modal (desktop, `>1024px`) e modal (mobile, `<=1024px`).
- O `AppSidebar` recebe `isNotificationCenterOpen` e `onToggleNotificationCenter`
  para acionar o sino; o `AppShell` abre, fecha e desmonta o painel.
- No desktop (`>1024px`), o Centro abre como **popover não-modal** ancorado ao
  sino, à direita da sidebar e alinhado pela borda inferior; a sidebar permanece
  expandida via `.sidebar--pinned`. Não há `inert`, backdrop nem focus trap;
  fecha por clique fora, `Esc` ou novo clique no sino, devolvendo o foco ao sino.
- No mobile (`<=1024px`), abrir o Centro fecha o drawer da sidebar e exibe um
  **bottom sheet** com backdrop (`--overlay-backdrop`), `aria-modal`, focus trap
  e `inert` na sidebar e no `app-shell__main`. Fecha pelo backdrop, botão de
  fechar ou `Esc`, devolvendo o foco ao botão de menu.
- O Centro move o foco para o botão de fechar ao abrir; apenas no modo modal
  prende o `Tab` no diálogo.

### 4.4 Exceção: login

`AppShell` compara `page.url.pathname` com `/login` e, nessa rota:

- não renderiza `AppSidebar`;
- não renderiza o botão de menu mobile;
- o conteúdo ocupa toda a largura disponível.

---

## 5. Responsividade e acessibilidade

- **Desktop (hover disponível, ponteiro fino e largura > 1024px):**
  - a sidebar é fixa e exibida como trilho compacto (`--sidebar-width-compact`,
    **76px**);
  - o `AppShell` reserva esse trilho com `padding-left`, enquanto a expansão
    sobrepõe o conteúdo sem causar reflow;
  - a sidebar expande até `--sidebar-width-expanded` (**296px**) em `:hover`,
    quando algum elemento recebe `:focus-visible` ou enquanto o Centro de
    Notificações está aberto (`.sidebar--pinned`), restaurando logo, rótulos e
    campo de busca;
  - a expansão mantém a geometria dos controles: os ícones ficam no mesmo eixo
    nos dois estados, os rótulos não quebram nem encolhem e os blocos de texto
    preservam o espaço, evitando deslocamento dos botões sob o cursor;
  - no desktop a densidade é compacta (padding vertical de 16px, gap de 12px e
    linhas de 36px), com uma faixa ainda mais densa para alturas até 720px
    (linhas de 32px, gaps menores e padding vertical de 12px), para que o
    conteúdo caiba sem rolagem em viewports usuais; o `overflow-y` permanece
    apenas como fallback para telas muito baixas/zoom, com a barra de rolagem
    nativa oculta visualmente (`scrollbar-width: none` / `::-webkit-scrollbar`).
- **Touch acima de 1024px (sem hover):** a sidebar permanece expandida e sticky
  como fallback funcional; não há expansão por hover nesse cenário.
- **Mobile/tablet (até 1024px):**
  - a sidebar vira **off-canvas**, aberta pelo botão de menu no `app-shell__main`;
  - fecha ao clicar em um item, no backdrop ou pressionar `Esc`;
  - o backdrop é um `<button>` com rótulo acessível;
  - quando fechada, usa `visibility: hidden`, removendo os links da ordem de foco;
  - ao abrir, o `AppShell` marca a área principal como `inert`; ao fechar, o foco
    retorna ao botão de menu;
  - redimensionar para largura acima de 1024px fecha automaticamente o menu.
- Navegação usa `aside` + `nav` com rótulos acessíveis; o item ativo expõe
  `aria-current="page"`.
- Estados de foco visível foram preservados nos itens e ações.
- `prefers-reduced-motion` desativa as transições da sidebar.

---

## 6. Ajustes de layout

- `src/lib/styles/global.css`:
  - `.app-root` deixou de centralizar e de aplicar padding/gap; agora é apenas o
    wrapper de altura total com o fundo do tema;
  - `.content-container` passou a centralizar com `margin-inline: auto` e a aplicar
    `padding: var(--spacing-lg) var(--spacing-md)`;
  - novos tokens do shell: `--sidebar-width-compact`,
    `--sidebar-width-expanded` e `--mobile-bar-height`.
- `src/routes/(public)/login/+page.svelte` e `LoginForm.svelte`: o wrapper passou a
  usar `flex: 1`, largura máxima e padding responsivo para ocupar a área de
  conteúdo do shell sem a topbar; abaixo de 900px o banner lateral é ocultado.
- `src/lib/types/icons.ts`: inclui os ícones usados pelo shell (`menu`, `search`,
  `addCircle`, `close`, `logout`, `adminPanel`, `lightMode`/`darkMode`, entre outros).

---

## 7. Arquivos alterados

Criados:

- `src/lib/components/layout/AppShell.svelte`
- `src/lib/components/layout/AppSidebar.svelte`
- `src/lib/components/layout/AppSidebar.test.ts`
- `src/lib/components/layout/AppShell.test.ts`

Alterados:

- `src/routes/+layout.svelte`
- `src/routes/(public)/+layout.svelte`
- `src/routes/(app)/+layout.svelte`
- `src/routes/(admin)/+layout.svelte`
- `src/routes/(public)/login/+page.svelte`
- `src/lib/components/forms/LoginForm.svelte`
- `src/lib/components/NotificationBell.svelte`
- `src/lib/styles/global.css`
- `src/lib/types/icons.ts`
- `src/lib/services/access.service.ts` (navegação e home por permissões)
- `src/routes/(admin)/fila/[protocolo]/components/SpecTabs.svelte` (abas por chave/custódia)
- `src/routes/(public)/acompanhar/[protocolo]/components/RequesterDetails.svelte`
  (toolbar sticky sem a topbar antiga)
- `src/lib/components/NotificationCenter.svelte` (destino interno x público e foco)

Removidos:

- `src/lib/components/Header.svelte`
- `src/lib/components/layout/AppTopBar.svelte`
- `src/lib/components/layout/AppTopBar.test.ts`

---

## 8. Validação

Executado com Node 24 (exigência do projeto):

```bash
npm run format
npm run lint
npm run check
npm test
npm run build
```

Resultado: formatação e lint sem erros, `svelte-check` com 0 erros e 0 warnings,
testes unitários verdes e build concluído. A navegação por permissões e a busca
global têm cobertura em `AppSidebar.test.ts`; o comportamento do shell mobile e
do Centro de Notificações fica em `AppShell.test.ts`.

---

## 9. Como evoluir

- Novos itens de navegação devem ser adicionados em `AppSidebar.svelte`, seguindo o
  mesmo padrão de `NavItem` (`name`, `icon`, `href` via `resolve()` e regra de
  permissão com `has`/`hasAny`).
- Ações globais (busca, notificações, tema, perfil, logout) pertencem à
  `AppSidebar`; o estado do `NotificationCenter` permanece no `AppShell`.
- Se uma nova rota não deve exibir a barra lateral, estenda a condição `showSidebar`
  no `AppShell` (mantendo a regra em um único lugar).
