## Resumo

<explique o que foi alterado e por quê, em poucas frases>

## Alterações realizadas

- <alteração 1>
- <alteração 2>

## Tipo de alteração

- [ ] `feat` — nova funcionalidade
- [ ] `fix` — correção
- [ ] `docs` — documentação
- [ ] `refactor` — reorganização sem mudança de comportamento
- [ ] `chore` — configuração, dependências ou manutenção
- [ ] `style` — alteração exclusivamente visual ou de formatação

## Issue relacionada

Issue principal: #<preencher> ou Nenhuma

Issues relacionadas:

- Nenhuma; ou
- #<preencher>

<!-- Não utilize `Closes #NNN`: o fechamento da issue é manual. -->

## Antes e Depois

<!-- Obrigatório quando houver alteração visual: capture a mesma rota, viewport e
     estado antes e depois, com dados fictícios e sem dados sensíveis nos prints.
     Se não houver alteração visual, substitua TODA esta seção (incluindo o
     aviso de versão abaixo e os subitens Antes/Depois) por:
     "N/A — sem alteração visual." + justificativa em uma frase. -->

> **Requisito — GitHub CLI atualizado:** para anexar os prints via CLI é
> necessário `gh` na versão **>= 2.99.0** (a flag `--attach` foi lançada nessa
> versão). Confira com `gh --version` e atualize o CLI antes de criar a PR —
> versões anteriores falham com "unknown flag: --attach".
> Remova este aviso ao finalizar a descrição.

### Antes

![Antes: <descrição da tela/estado antes da alteração>](antes.png)

### Depois

![Depois: <descrição da tela/estado depois da alteração>](depois.png)

<!--
  Criar a PR já com os prints via CLI (os arquivos ficam fora do repositório e NÃO devem ser
commitados — confira `git status` antes; o `gh` envia as imagens e reescreve
as referências locais acima). Mantenha o arquivo do corpo (--body-file) e os
prints no mesmo diretório temporário:

  gh pr create --title "<tipo>(<escopo>): <descrição>" \
    --body-file <corpo-da-pr.md> \
    --attach '<caminho-absoluto>/antes.png#Antes: <descrição da tela>' \
    --attach '<caminho-absoluto>/depois.png#Depois: <descrição da tela>'

  Dicas: use caminho absoluto no --attach (as referências do corpo são
  resolvidas a partir do diretório do --body-file); o alt text que vale é o
  das referências acima quando elas já existem; imagens até 10 MB (limite do
  upload web); `--attach` não funciona com `--web` nem com `--dry-run`.
  Opcional: `--draft` para criar em rascunho e marcar pronta após conferir
  os anexos (`gh pr ready`).

  Pela web: substitua as referências locais `antes.png`/`depois.png` pelos
  uploads feitos na própria descrição (arrastar e soltar gera a URL do
  arquivo). Se a PR já foi criada, corrija depois com:

  gh pr edit <número> --body-file <corpo-da-pr.md> \
    --attach '<caminho-absoluto>/antes.png' \
    --attach '<caminho-absoluto>/depois.png'
-->

## Escopo não incluído

- Nenhum; ou
- <item deixado de fora>

## Como validar

1. <passo reproduzível baseado nas mudanças>
2. <passo reproduzível baseado nas mudanças>

<!-- Antes de abrir o PR, execute conforme aplicável (ver
     docs/03-Padrões-de-Desenvolvimento.md, seção 13):

     npm run format
     npm run lint
     npm run check
-->

## Evidências

<evidências complementares ao Antes e Depois (logs, respostas da API, diagramas) ou "A preencher">

## Impactos, dependências e limitações

<descreva ou "Nenhum impacto, dependência ou limitação conhecida.">

## Checklist do autor

- [ ] Revisei minhas próprias alterações.
- [ ] A alteração atende aos critérios de aceite.
- [ ] O PR está limitado ao escopo da issue.
- [ ] Removi arquivos, logs e comentários temporários.
- [ ] Executei as validações disponíveis (`format`, `lint`, `check`).
- [ ] Adicionei evidências quando aplicável.
- [ ] Em alteração visual, incluí os prints de antes e depois (mesma rota/viewport/estado).
- [ ] Ao anexar prints via CLI, confirmei `gh --version` >= 2.99.0, usei `--attach` e não commitei os arquivos de imagem.
- [ ] Atualizei a documentação necessária.
- [ ] Não incluí credenciais, dados sensíveis ou informações restritas (prints inclusos).
- [ ] O PR está pronto para revisão.
