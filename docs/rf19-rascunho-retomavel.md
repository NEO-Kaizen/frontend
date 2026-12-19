# Rascunho Retomável (RF19)

**RF:** RF19 · **Status:** Implementado
**Arquivo:** `docs/rf19-rascunho-retomavel.md`

---

## 1. Objetivo

Permitir que o solicitante **retome o preenchimento** de uma solicitação em outro
dispositivo ou sessão, desde que autenticado com a mesma identidade. O rascunho
passa a ser persistido no **servidor**, vinculado à conta — não apenas ao
navegador. A tela de solicitação continua **pública**: a sessão é opcional e só
habilita a sincronização no servidor.

O backend é a fonte de verdade do contrato e da identidade. O frontend apenas
carrega, salva e descarta o rascunho.

---

## 2. Escopo e não escopo

### No escopo

- Rascunho por usuário autenticado, retomável entre dispositivos/sessões.
- Tela pública: visitantes preenchem e salvam apenas no `localStorage`.
- Leitura do rascunho no SSR, junto ao carregamento da página.
- Gravação no servidor com debounce após edição (cache local imediato).
- Gravação antecipada ao trocar de etapa: o snapshot pendente é enviado antes de
  navegar, sem depender de validação ou confirmação da etapa.
- Descarte do rascunho no servidor ao concluir o envio.
- Retomada do rascunho local como fallback quando o servidor não tem rascunho
  ou falha na leitura.

### Fora do escopo

- Sincronização no servidor sem sessão: o rascunho fica apenas no dispositivo
  (`localStorage`).
- Tela administrativa para inspecionar rascunhos de terceiros.
- Sincronização em tempo real entre abas/dispositivos (o último envio vence).

---

## 3. Contrato consumido

Endpoints autenticados por cookie de sessão (`credentials: 'include'`):

| Método   | Rota              | Efeito                                      |
| -------- | ----------------- | ------------------------------------------- |
| `GET`    | `/requests/draft` | Lê o rascunho do usuário (ou `null`)        |
| `PUT`    | `/requests/draft` | Cria/atualiza o rascunho (body `{ draft }`) |
| `DELETE` | `/requests/draft` | Descarta o rascunho do usuário              |

Resposta de `GET`/`PUT`:

```ts
interface RequestDraftResponse {
	draft: RequestDraftPayload | null;
	updatedAt: string | null;
}
```

Regras do backend: um rascunho por usuário, identidade (`fullName`,
`corporateEmail`) reescrita a partir da conta, TTL de 7 dias (`draft: null`
quando expirado).

---

## 4. Comportamento no frontend

### Precedência

1. **Servidor** (com sessão autenticada): se `GET /requests/draft` retorna
   rascunho, ele vence o cache local.
2. **Local** (`localStorage`): usado quando não há sessão, quando o servidor não
   tem rascunho ou quando a leitura falha. Sem login, é a única fonte.

A página `/solicitacao` não exige login. O modo de solicitação do portal não
bloqueia mais a tela: a presença de sessão é o que decide entre servidor +
local ou somente local.

Campos travados pelo perfil (`area`, `department`, `manager`) e a identidade da
sessão continuam sendo reaplicados sobre o rascunho — o perfil é a fonte de
verdade e pode ter mudado após o rascunho ser salvo.

### Gravação

- `localStorage` é atualizado a cada mudança (comportamento anterior mantido).
- Com sessão autenticada, um `PUT` é agendado com debounce de **1,5 s** após a
  primeira edição. O primeiro disparo (estado hidratado) **não** é enviado, para
  não criar rascunho vazio só por abrir o formulário; se uma edição acontecer
  antes desse primeiro disparo, ela é comparada com o estado hidratado e salva.
- Trocar de etapa (Avançar, Voltar ou clique no stepper) envia imediatamente o
  snapshot pendente, antes de validar/confirmar a etapa seguinte.
- Falhas de gravação não interrompem o preenchimento: o rascunho local permanece.

### Descarte

- **Envio concluído:** `DELETE /requests/draft` (best-effort) e limpeza do local.
- **Cancelar / sair:** limpa apenas o local; o rascunho do servidor permanece
  para retomada.
- **Logout / expiração de sessão:** limpa apenas o local; o rascunho do servidor
  permanece vinculado à conta e é retomado no próximo login.

---

## 5. Fluxo

```text
+page.server.ts (SSR)
  └─ sessão? getMyProfile + loadRequestDraft (paralelo)
        └─ serverDraft → +page.svelte → SolicitationForm(initialDraft)

SolicitationForm (init)
  ├─ initialDraft? → aplica (servidor vence)
  └─ senão (browser) → loadDraft() local

SolicitationForm (edição)
  ├─ saveDraft() local imediato
  ├─ debounce 1,5 s → saveRequestDraft() → PUT /requests/draft
  └─ troca de etapa → envia o snapshot pendente antes de navegar

SolicitationForm (envio ok)
  └─ discardRequestDraft() → DELETE /requests/draft + clearDraft()
```

---

## 6. Camadas e arquivos

- `src/lib/types/request.ts`: `RequestDraftPayload`, `RequestDraftFile`,
  `RequestDraftResponse`.
- `src/lib/api/request-draft.api.ts`: chamadas HTTP (e branch de mock em dev).
- `src/lib/services/request-draft.service.ts`: orquestração + validação da
  resposta, retornando `Result`.
- `src/lib/mocks/request-draft.mock.ts`: mock stateful por usuário (TTL 7 dias,
  identidade reescrita).
- `src/lib/services/solicitation-draft.service.ts`: cache local e
  `isValidSolicitationDraft`.
- `src/routes/(public)/solicitacao/+page.server.ts`: carrega o rascunho no SSR.
- `src/routes/(public)/solicitacao/+page.svelte`: repassa `initialDraft`.
- `src/routes/(public)/solicitacao/components/solicitation-form/SolicitationForm.svelte`:
  hidratação, debounce de gravação e descarte no envio.

---

## 7. Limitação conhecida (modo mock)

O mock de desenvolvimento mantém o store em memória por processo. Como o `GET`
ocorre no SSR (Node) e o `PUT` no cliente (browser), os stores não são
compartilhados: em dev, a retomada entre reloads cai no cache local. A retomada
entre dispositivos deve ser validada com o backend real ou com mock HTTP de E2E.

---

## 8. Testes

- Unitários: `request-draft.service.test.ts` (validação, erros, `Result`),
  `request-draft.mock.test.ts` (identidade, isolamento por usuário, TTL,
  descarte) e `request-draft.api.test.ts` (transporte GET/PUT/DELETE).
- E2E: `tests/e2e/rascunho-retomavel.spec.ts` com mock HTTP stateful
  (`npm run test:e2e:rf19`), cobrindo retomada do rascunho do servidor, ausência
  de `PUT` no estado hidratado, gravação seguida de retomada em outro contexto,
  autosave em Demanda/Operacional/Complementar antes de avançar de etapa e tela
  sem sessão abrindo com rascunho apenas no `localStorage`.
  Lacunas conhecidas desta suíte: temporização exata do debounce de 1,5 s,
  `Cancelar`/logout preservando o rascunho do servidor e `DELETE` no envio
  concluído.
- Integração contínua: job `e2e-rf19` no CI executa `npm run test:e2e:rf19`;
  `tests/e2e/README.md` documenta portas e variáveis da suíte (padrão de API
  `43174`, app `5198`).
- Validação: `npm run check`, `npm run lint`, `npm test` e
  `npm run test:e2e:rf19`.
- Resultado da última execução (2026-12-15, Node 24): lint e check sem erros;
  `npm test` com 85 arquivos/613 testes passando; `npm run test:e2e:rf19` com
  6/6 testes passando.

---

## 9. Alteração: tela pública e autosave por etapa (2026-12-15)

### Problema corrigido

- A rota `/solicitacao` redirecionava para o login quando o portal estava em
  `AUTHENTICATED`, impedindo o uso anônimo do formulário.
- Com o portal em `PUBLIC`, mesmo um usuário logado ficava restrito ao
  `localStorage`: o rascunho do servidor não era carregado nem atualizado.
- Uma edição feita antes da primeira execução do `$effect` podia ser confundida
  com o estado hidratado e não gerava `PUT` (perda silenciosa no servidor).

### Comportamento atual

| Sessão    | Modo do portal           | Tela `/solicitacao` | Persistência do rascunho  |
| --------- | ------------------------ | ------------------- | ------------------------- |
| Visitante | `PUBLIC`/`AUTHENTICATED` | Abre normalmente    | somente `localStorage`    |
| Logado    | `PUBLIC`/`AUTHENTICATED` | Abre normalmente    | servidor + `localStorage` |

O modo do portal deixa de decidir o acesso à tela. A presença de sessão
autenticada é o que decide entre servidor + local ou apenas local.

### Mudanças técnicas

- `src/routes/(public)/solicitacao/+page.server.ts`: removido o
  `redirectToLogin`; `getMyProfile` e `loadRequestDraft` rodam apenas quando
  `locals.user` existe, independentemente do modo do portal.
- `SolicitationForm.svelte`: `shouldSyncServerDraft` passa a ser `hasSession`
  (antes exigia `solicitationMode === 'AUTHENTICATED'`).
- Primeiro `$effect`: o estado hidratado é comparado por assinatura
  (`hydratedDraftSignature` com `untrack`) para não enviar `PUT` só por abrir o
  formulário, mas ainda salvar uma edição feita antes do primeiro disparo.
- `flushScheduledServerSave()` envia imediatamente o snapshot pendente ao
  avançar, voltar, clicar no stepper ou sair da rota — sem esperar o debounce de
  1,5 s e sem depender da validação da etapa.
- O bloqueio de identidade (`shouldLockIdentity`) continua restrito ao modo
  `AUTHENTICATED` com sessão; o envio da solicitação segue as regras de
  permissão do backend.

### Cobertura adicionada

`tests/e2e/rascunho-retomavel.spec.ts` agora tem 6 cenários:

1. retomada do rascunho do servidor sem `PUT` no estado hidratado;
2. gravação após edição e retomada em outro contexto;
3. autosave da Demanda antes de avançar;
4. autosave do Operacional antes de avançar;
5. autosave do Complementar antes de avançar;
6. visitante sem sessão: tela abre e o rascunho fica apenas no `localStorage`.

### Validação

- `npm run lint` e `npm run check`: sem erros ou warnings.
- `npm test`: 85 arquivos / 613 testes passando (o teste de
  `SlaPolicyCard` pode estourar timeout sob carga da suíte completa; isolado,
  passa).
- `npm run test:e2e:rf19`: 6/6 testes passando.
- Verificação manual com backend real em modo `PUBLIC`: usuário logado salvou a
  Demanda no servidor antes de avançar e retomou após reload; visitante manteve
  apenas o cache local.
