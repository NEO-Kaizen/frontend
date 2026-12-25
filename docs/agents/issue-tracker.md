# Rastreador de issues: GitHub

Issues e specs do frontend vivem no GitHub em `NEO-Kaizen/frontend`. Use a CLI
`gh` para todas as operações.

Dentro de um clone, o `gh` infere o repositório a partir de `git remote -v`.
Fora dele, passe `--repo NEO-Kaizen/frontend`.

## Convenções

- **Criar uma issue**: `gh issue create --title "..." --body "..."`. Use um
  heredoc para corpos com múltiplas linhas.
- **Ler uma issue**: `gh issue view <number> --comments`, buscando também os
  labels.
- **Listar issues**: `gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'`
  com os filtros apropriados de `--label` e `--state`.
- **Comentar em uma issue**: `gh issue comment <number> --body "..."`.
- **Aplicar / remover labels**: `gh issue edit <number> --add-label "..."`
  / `--remove-label "..."`.
- **Fechar**: `gh issue close <number> --comment "..."`.

## Pull requests como canal de triagem

**PRs como canal de solicitações: não.** A triagem cobre apenas issues.

## Dependências nativas entre issues

Quando o repositório tiver dependências nativas habilitadas, use-as para
registrar bloqueios entre tickets:

- **Criar a aresta**:
  `gh api --method POST repos/<owner>/<repo>/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`
- **Descobrir o database id do bloqueador**:
  `gh api repos/<owner>/<repo>/issues/<n> --jq .id`

Use o **database id** numérico do bloqueador, não o `#number` nem o `node_id`.
O GitHub reporta `issue_dependencies_summary.blocked_by` com os bloqueadores
abertos. Onde dependências não estiverem disponíveis, use uma linha
`Bloqueado por: #<n>, #<n>` no topo do corpo da issue.

## Quando uma skill diz "publicar no rastreador de issues"

Crie uma issue no GitHub.

## Quando uma skill diz "buscar o ticket relevante"

Execute `gh issue view <number> --comments`.
