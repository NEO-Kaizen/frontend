# Encerramento de Sessão por Inatividade (RF23)

**RF:** RF23 · **Sprint:** 3 · **Status:** Implementado (issues #346 e #347)
**Arquivo:** `docs/rf23-session-idle.md`

---

## 1. Objetivo

Este documento define como o sistema deve **encerrar a sessão do usuário por
inatividade**, com **aviso prévio** e **exigência de reautenticação** para novas
ações após a expiração.

A regra de segurança é imposta pelo **backend**. O frontend faz apenas a
detecção de atividade, a contagem regressiva e a condução da experiência
(aviso, continuar sessão, reautenticação). O frontend nunca é a autoridade sobre
a validade da sessão.

---

## 2. RF23

> **RF23 — Encerrar sessão por inatividade.** O sistema deve encerrar a sessão do
> usuário após período de inatividade. Sessão expira após inatividade
> configurável; aviso prévio antes da expiração; nova ação exige reautenticação.

### Interpretação

- **Inatividade** = ausência de ação do usuário (mouse, teclado, toque, rolagem).
  Não é inatividade a aplicação fazer polling, manter uma conexão aberta ou
  executar timers em segundo plano.
- **Configurável** = o tempo é definido no **backend, por ambiente/configuração**,
  e exposto ao frontend (não há tela administrativa nesta entrega).
- **Aviso prévio** = antes de expirar, a interface avisa e oferece continuar.
- **Nova ação exige reautenticação** = depois de expirada, qualquer tentativa de
  ação leva ao login (reautenticação), preservando o destino (`returnTo`).

---

## 3. Escopo e não escopo

### No escopo

- Expiração de sessão autenticada por inatividade, imposta no backend.
- Detecção de atividade do usuário no frontend e renovação da sessão enquanto
  houver atividade.
- Aviso prévio com contagem regressiva e ações “Continuar sessão” / “Sair agora”.
- Reautenticação após expiração (redirecionar ao login com `returnTo` e motivo).
- Tratamento central do erro `session_expired` (401) na camada de API.
- Sincronização entre abas.
- Acessibilidade do aviso (teclado, foco, leitor de tela).
- Encerrar a conexão SSE de notificações ao expirar/sair.

### Fora do escopo

- Tela de Configurações para editar o tempo de inatividade.
- Expiração de sessão pública de acompanhamento (não há sessão autenticada).
- Aviso por e-mail/notificação externa da expiração.
- “Lembrar de mim” ou renovação automática sem ação do usuário.
- Timeout absoluto de sessão independente de atividade.

---

## 4. Configuração

O tempo de inatividade é definido no backend por variáveis de ambiente e
**exposto ao frontend** na validação da sessão. O frontend **não** mantém valor
fixo próprio; usa sempre o que o backend informar.

| Chave (proposta)                 | Significado                            | Default proposto |
| -------------------------------- | -------------------------------------- | ---------------: |
| `SESSION_IDLE_TIMEOUT_SECONDS`   | Tempo de inatividade até expirar       |    1800 (30 min) |
| `SESSION_WARNING_BEFORE_SECONDS` | Antecedência do aviso antes de expirar |       60 (1 min) |

> Os defaults acima são **propostas** e devem ser confirmados com Produto. O
> backend é a fonte da verdade: valores inválidos caem no default do backend.

---

## 5. Contexto atual da sessão no código

- A sessão é um cookie **HttpOnly** `session_id`. O frontend não lê o token.
- A cada requisição SSR, `src/hooks.server.ts` lê o cookie, chama
  `getMe()` (`src/lib/services/auth.service.ts`) e preenche `locals.user` via
  `GET /auth/me`.
- O layout raiz (`src/routes/+layout.server.ts`) expõe `user` e `portalConfig`
  para as páginas.
- Os guards (`src/lib/services/access.service.ts`) redirecionam sessão ausente
  para `/login?returnTo=<rota>`.
- Chamadas de API no cliente usam `credentials: 'include'`
  (`src/lib/api/client.ts`) e vão direto ao backend.
- O canal de notificações é um **SSE de longa duração**
  (`src/lib/services/notification-stream.service.ts`), com reconexão automática.
- O logout limpa o rascunho local (`clearDraft`) e redireciona para o login
  (`src/lib/components/layout/AppSidebar.svelte`). O rascunho do servidor (RF19)
  permanece vinculado à conta e é retomado no próximo login.

---

## 6. Regras de inatividade

1. **Deslizante (sliding):** cada atividade do usuário reinicia a contagem.
2. **Prazo calculado no servidor:** o servidor guarda o instante da última
   atividade e calcula `expiresAt`. Esse valor é o que vale.
3. **Atividade não é polling:** requisições automáticas (SSE, contadores,
   notificações) **não** renovam a sessão. Só ação do usuário e o endpoint
   explícito de “toque” renovam.
4. **Sem atividade por `idleTimeout`:** a sessão expira; requisições seguintes
   recebem `401 session_expired` e o cookie é invalidado.
5. **Rascunhos:** ao expirar/sair, o rascunho **local** é limpo (mesma semântica
   do logout atual), para não deixar dados sensíveis no navegador. O rascunho do
   servidor (RF19) não é apagado.

---

## 7. Contrato backend (proposta)

A forma final do contrato fica a cargo da OpenAPI do backend. Esta seção define
o mínimo que o frontend precisa.

### 7.1 `GET /auth/me` (existente, estendido)

Além do usuário atual, a resposta passa a incluir o bloco `session`:

```jsonc
{
	"id": "…",
	"name": "…",
	"email": "…",
	"profile": { "id": "…", "name": "…", "isRoot": false },
	"mustChangePassword": false,
	"permissions": [],
	"session": {
		"idleTimeoutSeconds": 1800,
		"warningBeforeSeconds": 60,
		"expiresAt": "2026-01-01T12:30:00.000Z",
		"serverTime": "2026-01-01T12:00:00.000Z"
	}
}
```

- `expiresAt` e `serverTime` em ISO 8601 (UTC). `serverTime` permite corrigir o
  desvio de relógio do cliente.
- Se o backend não enviar `session`, o frontend não exibe contagem nem aviso
  (degrada sem quebrar), mas o backend ainda expira a sessão.

### 7.2 `POST /auth/session/touch`

- Autenticado. Renova a atividade e devolve o bloco `session` atualizado.
- Usado pelo frontend em atividade do usuário (com throttle) e no botão
  “Continuar sessão”.
- Se a sessão já expirou, responde `401 session_expired`.

### 7.3 Códigos de erro

| HTTP | `code`            | Quando                                        | Frontend                          |
| ---: | ----------------- | --------------------------------------------- | --------------------------------- |
|  401 | `session_expired` | Sessão encerrada por inatividade              | Redireciona ao login com motivo   |
|  401 | `unauthenticated` | Sem cookie / sessão inválida por outro motivo | Redireciona ao login (sem motivo) |

O backend deve **invalidar o cookie** ao expirar e não reabrir a sessão
automaticamente.

---

## 8. Comportamento no frontend

### 8.1 Máquina de estados

```
active ──(restante ≤ warningBefore)──▶ warning ──(restante ≤ 0)──▶ expired
  ▲                                       │
  └──────────── “Continuar sessão” ◀──────┘
```

- **active:** `restante > warningBeforeSeconds`.
- **warning:** `0 < restante ≤ warningBeforeSeconds`; modal aberto com contagem.
- **expired:** `restante ≤ 0` ou resposta `401 session_expired`; redireciona ao
  login preservando `returnTo` e o motivo `idle`.

Componente montado no layout raiz, **ativo apenas quando `user` existir**
(não interfere em páginas públicas sem sessão).

### 8.2 Tempo e relógio

- O contador é derivado de `expiresAt` e do desvio `serverTime − now` no momento
  da leitura. Não se assume relógio do cliente correto.
- Em `visibilitychange`/`focus`, o restante é **recalculado** (timers de abas em
  segundo plano são estrangulados pelo navegador).
- Se ao voltar o restante já for ≤ 0, vai direto para `expired` (sem aviso).

### 8.3 Atividade

- Contam como atividade: `pointerdown`, `keydown`, `wheel`, `touchstart` e
  `scroll` (com throttle).
- Não contam: timers, polling, SSE, navegação automática.
- Renovação: no máximo um `touch` a cada `ACTIVITY_TOUCH_THROTTLE` (ex.: 60 s).
  A resposta atualiza `expiresAt`; falha `401 session_expired` → `expired`.

### 8.4 Expiração e reautenticação (híbrida)

- Dentro do aviso, **“Continuar sessão”** renova sem pedir senha (a sessão ainda
  é válida).
- Depois de expirada, **qualquer ação exige reautenticação**: redireciona para
  `/login?returnTo=<rota>&reason=idle`, e a tela de login informa o motivo.
- O `returnTo` reaproveita a validação existente (`isAllowedReturnTo`).
- “Sair agora” executa o logout normal (sem `reason`).

---

## 9. Aviso e acessibilidade

- Diálogo `role="alertdialog"` com `aria-modal="true"`, título e descrição
  associados.
- Texto: “Sua sessão vai expirar por inatividade em X.”, com botões
  **Continuar sessão** (ação primária) e **Sair agora**.
- Foco move para “Continuar sessão” ao abrir; foco preso no diálogo; restaurado
  ao fechar. O `Escape` é capturado na fase de captura e interrompido com
  `stopImmediatePropagation()`, para não fechar um modal ou painel abaixo do
  alertdialog (que exige uma resposta explícita).
- A contagem é anunciada em degraus conservadores (`60/30/10/5/1`), não a cada
  segundo, para não poluir leitores de tela nem superestimar o tempo restante;
  atualização visual a cada segundo é permitida.
- Respeitar `prefers-reduced-motion`; contraste conforme o design system.

---

## 10. Múltiplas abas e ciclo de vida

- Canal `BroadcastChannel('rf23-session')` (fallback `storage`).
- Mensagens: `{ type: 'touch', expiresAt }`, `{ type: 'expired' }`,
  `{ type: 'logout' }`.
- Um “toque” em qualquer aba atualiza as demais; expirar/sair em uma aba leva as
  demais ao login.
- Ao montar/desmontar, remover listeners e timers; fechar o SSE ao expirar/sair.

---

## 11. Pontos de atenção

- **SSE de notificações:** a conexão (`EventSource` com credenciais) não pode
  renovar inatividade. O backend deve ignorar o stream e reenvios no cálculo de
  atividade; o frontend fecha o stream ao expirar/sair.
- **Polling:** contadores/notificações em segundo plano também não renovam.
  Renovação só por ação do usuário ou `POST /auth/session/touch`.
- **Chamadas diretas do cliente:** podem renovar no servidor sem o front saber.
  Por isso o front atualiza `expiresAt` a cada `touch` de atividade; um aviso
  ocasional antecipado é aceitável (lado seguro).
- **SSR:** requisições de navegação passam por `/auth/me`. Sessão expirada vira
  `locals.user = null`; páginas públicas seguem anônimas, sem modal.
- **Laços de redirecionamento:** excluir `/login` e `/redefinir-senha` do
  mecanismo de motivo/aviso.
- **Dados sensíveis:** limpar rascunho local ao expirar, como no logout (o
  rascunho do servidor — RF19 — permanece).

---

## 12. Diretrizes de implementação (frontend)

| Responsabilidade                | Arquivo (proposta)                                             |
| ------------------------------- | -------------------------------------------------------------- |
| Tipos do bloco de sessão        | `src/lib/types/auth.ts`                                        |
| Sanitização da sessão           | `src/lib/services/session.service.ts`                          |
| Chamada de `touch`              | `src/lib/api/auth.api.ts` + `src/lib/services/auth.service.ts` |
| Detecção de atividade/throttle  | `src/lib/utils/activity-tracker.ts`                            |
| Máquina de estados + timers     | `src/lib/states/session-idle.svelte.ts`                        |
| Diálogo de aviso acessível      | `src/lib/components/layout/SessionExpiryDialog.svelte`         |
| Montagem global (só com sessão) | `src/routes/+layout.svelte`                                    |
| Sinal central de `401`          | `src/lib/api/client.ts` (evento) + estado de sessão            |
| Mensagem de motivo no login     | `src/routes/(public)/login/+page.svelte` / `LoginForm.svelte`  |

Regras de camada (ver `frontend-architecture`): componentes não chamam API;
o `client.ts` não navega — apenas sinaliza via evento, e o estado de sessão
decide o redirecionamento.

---

## 13. Critérios de aceite

- [x] A sessão expira após o tempo de inatividade configurado no backend,
      exposto ao frontend (sem valor fixo no front).
- [x] Atividade do usuário reinicia a contagem; polling/SSE não reiniciam.
- [x] Um aviso prévio aparece antes da expiração, com contagem e ações.
- [x] “Continuar sessão” renova a sessão enquanto ainda é válida.
- [x] Após expirar, qualquer ação exige reautenticação via login, preservando o
      destino (`returnTo`) e informando o motivo `idle`.
- [x] `401 session_expired` é tratado de forma central, sem mensagens duplicadas.
- [x] O comportamento é sincronizado entre abas.
- [x] O aviso é acessível: teclado, foco preso e restaurado, leitor de tela.
- [x] Sessões públicas (sem login) não são afetadas.
- [x] Sem timers/listeners órfãos; SSE fechado ao expirar/sair.

---

## 14. Casos de teste

**Unitários (frontend)**

- Cálculo do restante com desvio de relógio (`serverTime`).
- Transições `active → warning → expired` e “Continuar sessão”.
- Throttle de atividade e recálculo em `visibilitychange`.
- Propagação via `BroadcastChannel` (touch, expired, logout).

**Backend**

- Expiração no limite do tempo; `touch` reinicia; requisição após expirar →
  `401 session_expired` com cookie limpo.
- SSE e endpoints de polling não renovam a sessão.

**E2E**

- Login → inatividade (relógio controlado) → aviso → continuar → segue logado.
- Login → inatividade → expirar → redirect ao login com `reason=idle` e
  `returnTo`.
- Duas abas: expiração em uma leva a outra ao login.

---

## 15. Decisões

| Ponto                   | Decisão                                      | Motivo                                             |
| ----------------------- | -------------------------------------------- | -------------------------------------------------- |
| Autoridade da expiração | Backend                                      | Segurança; o front não pode ser a fonte da verdade |
| Fonte de configuração   | Env/backend, exposta via `/auth/me`          | “Configurável” sem criar tela administrativa       |
| Reautenticação          | Híbrida: modal “Continuar”; expirado → login | Boa UX quando há tempo; seguro quando já expirou   |
| Definição de atividade  | Ação do usuário; background não conta        | Evita sessão eterna por polling/SSE                |
| Escopo                  | Apenas sessão autenticada                    | Acompanhamento público não usa sessão              |
| Múltiplas abas          | Sincronizar estado (MVP)                     | Evita comportamentos divergentes entre abas        |

### Confirmado com o backend

- Defaults: `SESSION_IDLE_TIMEOUT_SECONDS=1800` e
  `SESSION_WARNING_BEFORE_SECONDS=60`, com `warning < timeout`.
- Endpoint de renovação: `POST /auth/session/touch`; bloco `session` aninhado
  em `/auth/me` e na raiz na resposta do `touch`.
- `401` com `code: session_expired` no envelope de erro.
- Rascunho local é limpo ao expirar, com a mesma semântica do logout.

---

## 16. Documentos relacionados

- `src/hooks.server.ts`, `src/lib/services/auth.service.ts` (validação de sessão).
- `src/lib/services/access.service.ts` (guards e `returnTo`).
- `src/lib/api/client.ts` (transporte e tratamento de erro).
- `src/lib/services/notification-stream.service.ts` (SSE de notificações).
- `src/lib/components/layout/AppSidebar.svelte` (logout e limpeza de rascunho).
- `docs/02-Arquitetura-Frontend.md` (camadas e sessão/SSR).

---

## 17. Regra central

> **A sessão é encerrada por inatividade no servidor; o frontend apenas antecipa
> o aviso e conduz a reautenticação. Atividade é o que o usuário faz — não o que
> a aplicação faz em segundo plano.**
