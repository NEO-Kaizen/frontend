# ADR 0002 — Simplificação da interface de gestão de perfis

- Status: aceita
- Data: 2026-12-01
- Escopo: aba **Perfis** da tela `/usuarios` e página dedicada de permissões (RF22 — subissues #293/#294)
- Atualizado em 2026-12-02 pela #294: edição centralizada em página própria e leitura preservada para `profile:read`.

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
- a busca por perfil também aceita o nome legado como alias;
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

Cada botão usa `aria-label` como nome acessível. Quando a ação está bloqueada,
o motivo fica em um tooltip associado por `aria-describedby`, exibido no hover e
no foco de teclado — sem ícones informativos extras em cada linha.

### 4. Indicadores de status simplificados

- O status ativo/inativo passou a ser um texto visível (`Ativo`/`Inativo`) ao
  lado do nome, reforçado por um ponto colorido (WCAG 1.4.1);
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

### 6. Edição em página dedicada e leitura para `profile:read`

A coluna de permissões e o acordeão da tabela foram removidos. A edição passa a
acontecer em `/usuarios/perfis/[profileId]/permissoes`, com os modos criar,
duplicar, editar e visualizar derivados no `load` da rota a partir de
`profile:manage`. A rota exige `profile:read`; sem `profile:manage` ela resolve
sempre para o modo **visualização**. Mesmo com `profile:manage`, a ausência de
dominância estrita sobre o perfil (`canEditProfile`) força o modo **visualização**
— inclusive por deep link — para não permitir renomear um perfil além da alçada.
A tabela exibe “Ver permissões” tanto para
quem não pode gerenciar quanto para gestores sem alçada sobre a linha (por
exemplo, o perfil Root), já que `profile:manage` não implica dominância sobre
todos os perfis.

Nome e descrição continuam editáveis em **criar**, **duplicar** e **editar**;
somente o modo **visualização** usa o resumo do perfil. No modo **duplicar** não
são exibidos composição e flags: o endpoint de duplicação copia o perfil de
origem e aceita apenas nome e descrição. Mostrar controles editáveis que seriam
descartados no save seria enganoso. No modo **visualização**, composição e flags
aparecem somente-leitura.

O retorno para `/usuarios` usa `?tab=perfis` para preservar a aba de origem, com
`?saved=criado` ou `?saved=duplicado` quando aplicável. Ações bloqueadas
continuam expondo o motivo por `aria-describedby` e tooltip no hover/foco, agora
também na ação de editar permissões. Os campos ficam dentro de um `<form>`, de
modo que Enter também salva.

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
- leitores de tela recebem o nome da ação pelo `aria-label` e o motivo do
  bloqueio pelo `aria-describedby`; usuários de teclado com visão veem o mesmo
  motivo ao focar a ação;
- o layout da tabela fica mais compacto, com menos colunas e menos textos;
- a leitura da composição de permissões continua disponível para `profile:read`,
  sem exigir `profile:manage`, e também para gestores sem alçada sobre o perfil;
- nome e descrição seguem editáveis em qualquer modo de edição;
- a duplicação mantém a composição e as flags do perfil de origem, sem controles
  cujas edições seriam descartadas;
- o retorno da página de permissões volta para a aba Perfis, não para a lista de
  usuários, com feedback explícito após criar ou duplicar.
