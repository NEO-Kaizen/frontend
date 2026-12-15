# Visualização rápida da fila

**Feature:** Fila — Quick View · **Status:** Implementado
**Arquivo:** `docs/queue-quick-view.md`

---

## 1. Objetivo

Permitir que o usuário veja um resumo da solicitação diretamente na **Fila Centralizada**,
sem sair da página, mantendo o acesso ao detalhe completo para quem precisar. O protocolo
na tabela passa a abrir um modal de visualização rápida.

---

## 2. Comportamento

- O protocolo na tabela abre um **modal** com o resumo da solicitação.
- O modal é somente leitura e não dispara requisição: recebe o `RequestSummary` já carregado
  pela fila.
- A tabela mantém o comportamento anterior (link para o detalhe) quando `onselect` **não** é
  informado — a mudança é retrocompatível.

---

## 3. Resumo exibido no modal

| Campo           | Origem                                         |
| --------------- | ---------------------------------------------- |
| Demanda         | `demandTitle ?? processName`                   |
| Processo        | `processName`                                  |
| Prioridade      | Badge colorido por classe (`Crítica`…`Baixa`)  |
| Status          | Texto com ponto colorido via `statusToneClass` |
| Responsável     | `assignee` (`Sem responsável` quando nulo)     |
| Solicitante     | `requesterName`                                |
| Data de criação | `formatShortDate` + `formatShortTime`          |

Ações:

- **Fechar**: encerra o modal (`onclose`).
- **Abrir detalhe completo**: navega para `resolve('/(admin)/fila/[protocolo]', …)` e fecha
  o modal.

---

## 4. Contrato de props

### `SolicitationTable.svelte`

| Prop       | Tipo                                           | Efeito                                                                                  |
| ---------- | ---------------------------------------------- | --------------------------------------------------------------------------------------- |
| `onselect` | `(request: RequestSummary) => void` (opcional) | Presente: protocolo vira `<button aria-haspopup="dialog">`. Ausente: mantém `<a href>`. |

### `QuickViewModal.svelte`

| Prop      | Tipo             | Descrição                      |
| --------- | ---------------- | ------------------------------ |
| `request` | `RequestSummary` | Solicitação exibida no resumo. |
| `onclose` | `() => void`     | Fecha o modal.                 |

---

## 5. Acessibilidade

- O modal usa o componente `Modal` com `trapFocus` e rótulo por `title`.
- O protocolo interativo é um `<button type="button">` com `aria-haspopup="dialog"`.
- Foco visível no botão do protocolo e no link de detalhe (`:focus-visible`).
- Prioridade e status não dependem só da cor: exibem texto e rótulo.

---

## 6. Responsividade

- **≤ 480px:** o resumo passa de 2 para 1 coluna; as ações empilham em coluna reversa e
  ocupam a largura total.

---

## 7. Arquivos

| Arquivo                                                     | Responsabilidade                                       |
| ----------------------------------------------------------- | ------------------------------------------------------ |
| `src/lib/components/tables/SolicitationTable.svelte`        | Prop `onselect`; protocolo como botão ou link.         |
| `src/lib/components/tables/SolicitationTable.test.ts`       | Testa que `onselect` transforma o protocolo em botão.  |
| `src/routes/(admin)/fila/+page.svelte`                      | Estado `selectedRequest` e renderização do modal.      |
| `src/routes/(admin)/fila/components/QuickViewModal.svelte`  | Modal de resumo da solicitação.                        |
| `src/routes/(admin)/fila/components/QuickViewModal.test.ts` | Testes de renderização, fechamento e link de detalhe.  |
| `src/tests/setup.ts`                                        | Polyfill de `Element.animate` para jsdom (transições). |

---

## 8. Testes

- `SolicitationTable.test.ts`: com `onselect`, o protocolo é `button` (não `link`) e o clique
  chama `onselect` com a solicitação.
- `QuickViewModal.test.ts`: exibe o resumo; fecha pelo botão; o link "Abrir detalhe completo"
  aponta para o protocolo e fecha o modal. Usa fixture fictícia.

O polyfill de `Element.prototype.animate` em `src/tests/setup.ts` dispara `onfinish` via
`queueMicrotask`, permitindo testar componentes com `Modal`/transições no jsdom.

---

## 9. Como evoluir

- Novos campos do resumo entram na `<dl class="summary">` do `QuickViewModal`.
- Outras telas podem reutilizar o modal passando outro `detailRoute` — hoje o link usa a rota
  fixa `/(admin)/fila/[protocolo]`.
