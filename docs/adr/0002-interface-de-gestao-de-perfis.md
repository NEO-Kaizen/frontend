# ADR 0002 — Simplificação da interface de gestão de perfis

- Status: aceita
- Data: 2026-12-01
- Escopo: aba **Perfis** da tela `/usuarios` (RF22 — subissue #293)

## Contexto

A aba de perfis acumulava textos explicativos, indicadores de status redundantes e
ações textuais lado a lado em cada linha. O perfil de sistema aparecia com a
nomenclatura técnica “Admin Root”, pouco intuitiva para usuários administrativos,
e a ação de duplicar concorria visualmente com editar e ativar/desativar.

A identificação do perfil de sistema continua sendo responsabilidade de `isRoot`
(ver [ADR 0001](./0001-alcada-por-permissoes.md)). Nenhuma decisão aqui altera
autorização, contrato da API ou regras de alçada.

## Decisões

### 1. Nomenclatura do perfil de sistema

O perfil Root passa a ser exibido como **“Gestor Administrador”** em vez de
“Admin Root”. A mudança é apenas de apresentação:

- `isRoot` continua sendo a fonte de verdade para autorização e para o selo “Sistema”;
- `profileDisplayName` normaliza nomes legados (“Admin Root”) na leitura;
- os mocks e mensagens da interface foram atualizados para o novo termo;
- a normalização é só de exibição: o editor e o payload de atualização comparam
  pelo nome exibido, então abrir e salvar um perfil legado não dispara um
  renomeamento implícito no backend.

“Administrador” foi descartado porque já existe um perfil com esse nome no
catálogo. “Gestor Administrador” diferencia o perfil de sistema sem sugerir que
ele é atribuível a usuários.

### 2. Ação “Duplicar perfil” permanece — como ícone

A duplicação foi **mantida**. Ela não é apenas um atalho de criação: copia a
composição de permissões e as flags de atribuição, evitando remontar manualmente
um perfil extenso. Removê-la exigiria recriar a composição item a item, com risco
de erro e sem ganho funcional.

Para reduzir o ruído visual, a ação foi rebaixada de botão textual para ícone
(`content_copy`), com tooltip e rótulo acessível, como as demais ações da linha.

### 3. Ações representadas por ícones

As ações de linha passaram a ser ícones com identificação acessível:

| Ação      | Ícone          |
| --------- | -------------- |
| Editar    | `edit`         |
| Duplicar  | `content_copy` |
| Desativar | `block`        |
| Ativar    | `lockOpen`     |

Cada botão usa `title` como tooltip visual e `aria-label` como nome acessível.
Quando a ação está bloqueada, o motivo entra no próprio rótulo/tooltip, evitando
ícones informativos extras em cada linha.

### 4. Indicadores de status simplificados

- O status ativo/inativo virou um ponto colorido ao lado do nome, com texto
  equivalente para leitores de tela;
- a coluna “Atribuições” exibe apenas as flags habilitadas (Triagem e/ou
  Mapeamento) e usa “—” quando não há nenhuma;
- o selo do perfil de sistema passou de “Root” para “Sistema”;
- a coluna “Status” separada foi removida.

### 5. Redução de textos e reorganização

- Removido o cabeçalho redundante “Perfis de acesso” e seu subtítulo, já que a
  aba identifica a seção;
- removido o texto auxiliar do formulário de duplicação;
- o campo de busca passou a usar o rótulo curto “Buscar perfil...”;
- os cards de métricas de usuários deixam de aparecer na aba Perfis.

## Alternativas rejeitadas

- **Remover a duplicação**: reduziria um botão, mas obrigaria a recriar a
  composição manualmente e removeria uma funcionalidade suportada pelo backend.
- **Renomear para “Administrador”**: colidiria com o perfil já existente e
  confundiria os dois conceitos.
- **Manter botões textuais**: preserva a clareza, mas mantém a poluição visual que
  motivou a subissue.

## Consequências

- A interface exibe o perfil de sistema com nomenclatura acessível sem depender de
  alteração no backend;
- a duplicação continua disponível e coberta pelas mesmas regras de alçada;
- leitores de tela recebem nome da ação e motivo de bloqueio pelo `aria-label`;
- o layout da tabela fica mais compacto, com menos colunas e menos textos.

## Atualizacao #294

Leitura individual de perfil (GET /profiles/:id) adicionada. PATCH condicionado por escopo: modo identity-only envia apenas name/description. Rota dedicada de permissoes criada. ProfileCompositionSection refatorado (accordion removido).
