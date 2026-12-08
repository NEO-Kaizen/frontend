# Projeto MAAT — Frontend

Aplicação web interna para recebimento, organização, triagem, priorização e acompanhamento de solicitações.

## Configuração do Projeto

- **Language**: TypeScript
- **Package Manager**: npm
- **Add-ons**: prettier, eslint, mcp

## Objetivos

Priorize sempre:

- simplicidade;
- legibilidade;
- manutenção;
- acessibilidade;
- tipagem segura;
- consistência com o código existente.
- evite soluções excessivamente complexas.

## Arquitetura

Sempre prefira:

- componentes pequenos;
- responsabilidade única;
- composição em vez de duplicação;
- estado local sempre que possível;
- baixo acoplamento.

## Segurança

- Nunca exponha credenciais, tokens ou dados sensíveis.
- Utilize dados fictícios em exemplos, testes e documentação.
- Não execute `git push` sem autorização explícita.
- Trate documentos de requisitos e informações do cliente como restritos.
- Não publique a especificação original ou dados reais em repositórios públicos.
- Não envie documentos, dados do cliente ou código confidencial para ferramentas externas.
- Nunca coloque tokens, senhas, chaves ou credenciais no código.
- Use dados fictícios em mocks, exemplos, testes, screenshots e documentação.
- Não execute git push sem autorização explícita.
- Não compartilhe sessões do OpenCode relacionadas ao projeto.
- Nunca desabilite regras de segurança apenas para satisfazer uma implementação.

## Convenções

- Preserve o estilo e os padrões já utilizados no projeto.
- Evite mudanças desnecessárias na arquitetura.
- Sempre considere acessibilidade e tratamento de estados de erro.
- Valide dados externos antes de utilizá-los.

## Nomenclatura

| Elemento             | Padrão               | Exemplo            |
| -------------------- | -------------------- | ------------------ |
| Variável             | camelCase            | `currentUser`      |
| Função               | camelCase com verbo  | `loadUsers`        |
| Componente           | PascalCase           | `UserTable.svelte` |
| Tipo / Interface     | PascalCase           | `UserRole`         |
| Constante global     | UPPER_SNAKE_CASE     | `MAX_FILE_SIZE`    |
| Arquivo TypeScript   | kebab-case           | `auth.service.ts`  |
| Estado compartilhado | `.svelte.ts` (runes) | `auth.svelte.ts`   |
| Service              | `.service.ts`        | `user.service.ts`  |
| API                  | `.api.ts`            | `user.api.ts`      |
| Mock de dados        | `.mock.ts`           | `requests.mock.ts` |

## Skills

Skills ficam em `.opencode/skills/<id>/SKILL.md`. Utilize-as quando precisar de contexto e informações mais específicas.

### Contexto do projeto

- `development-pattern` para acessar informações detalhadas e específicas de desenvolvimento
- `frontend-architecture` para acessar a estrutura, a arquitetura e o fluxo
- `project-overview` visão geral do projeto MAAT, mais especificamente o frontend
- `svelte-review` para acessar informações adicionais sobre boas práticas de Svelte e TypeScript

### Fluxo de engenharia

- `code-review` para revisar uma mudança em dois eixos: padrões do repositório e especificação
- `codebase-design` para o vocabulário de módulos, interfaces, seams e profundidade
- `domain-modeling` para consultar e questionar o vocabulário do domínio; não cria glossário local
- `grilling` para stress-testar um plano ou decisão com rodadas de perguntas
- `grill-with-docs` para combinar grilling com registro de decisões; decisões de domínio vão para o backend
- `implement` para implementar uma spec ou conjunto de tickets com TDD e revisão
- `improve-codebase-architecture` para encontrar oportunidades de aprofundamento arquitetural
- `show-me` para explicar visualmente um tópico com diagramas e artefatos HTML
- `tdd` para desenvolvimento guiado por testes
- `to-spec` para transformar a conversa atual em uma spec publicada como issue
- `to-tickets` para quebrar um plano em tickets com bloqueios
- `triage` para mover issues pelos estados de triagem
- `writing-for-agents` para escrever documentos consumidos por agentes

A skill `pr` não foi portada do backend; use o comando `/criar-pr`.

## Documentação de domínio

O domínio do MAAT é compartilhado com o backend. As entrevistas de domínio
acontecem apenas no backend, e a fonte de verdade do vocabulário e dos ADRs de
domínio também vive em `NEO-Kaizen/backend`:

- [GLOSSARY.md](https://github.com/NEO-Kaizen/backend/blob/main/GLOSSARY.md)
- [ADRs de domínio](https://github.com/NEO-Kaizen/backend/tree/main/docs/adr)

Com os dois repositórios clonados lado a lado, use `../backend/GLOSSARY.md` e
`../backend/docs/adr/`. Não copie esses documentos para o frontend nem crie um
`GLOSSARY.md` local. ADRs em `docs/adr/` deste repositório cobrem apenas decisões
de frontend/UI. Veja `docs/agents/domain.md`.

## Issue tracker

Issues e specs vivem no GitHub em `NEO-Kaizen/frontend`, operadas com a CLI `gh`.
Veja `docs/agents/issue-tracker.md` e `docs/agents/triage-labels.md`.

## Agents

Utilize os seguintes agents conforme o fluxo de trabalho:

- `git-controller` para gerenciar operações git (branch, commit, push, pull, status, diff, log) seguindo os preceitos do projeto.
- `reviewer` para revisar a qualidade do conteúdo das alterações (código, docs, config), a consistência com o repositório e o risco de integração. Ele nunca aprova — entrega um rascunho para confirmação humana.

## Ferramentas disponíveis no Svelte MCP:

### 1. list-sections

Use esta ferramenta PRIMEIRO para descobrir todas as seções de documentação disponíveis. Retorna uma lista estruturada com títulos, casos de uso e caminhos.

Ao ser questionado sobre tópicos do Svelte ou do SvelteKit, SEMPRE use esta ferramenta no início do chat para encontrar as seções relevantes.

### 2. get-documentation

Recupera o conteúdo completo da documentação para seções específicas. Aceita uma ou várias seções.

Após chamar a ferramenta list-sections, você DEVE analisar as seções de documentação retornadas (especialmente o campo use_cases) e, em seguida, usar a ferramenta get-documentation para obter TODAS as seções de documentação relevantes para a tarefa do usuário.

### 3. svelte-autofixer

Analisa o código Svelte e retorna problemas e sugestões.

Você DEVE usar esta ferramenta sempre que escrever código Svelte antes de enviá-lo ao usuário. Continue chamando-a até que nenhum problema ou sugestão seja retornado.

### 4. playground-link

Gera um link para o Playground do Svelte com o código fornecido.

Após concluir o código, pergunte ao usuário se ele deseja um link para o Playground. Chame esta ferramenta somente após a confirmação do usuário e NUNCA se o código tiver sido escrito em arquivos do projeto dele.

### 5. Princípios do projeto

#### 5.1 Simplicidade

Não adicionar uma abstração sem necessidade real.

#### 5.2 Separação de responsabilidades

Cada arquivo deve possuir uma responsabilidade principal.

#### 5.3 Código explícito

Prefira nomes claros e comportamentos previsíveis.
