# Testes E2E

## Suítes

- `npm run test:e2e` — roda as suítes RF16 e RF10 e, em seguida, as demais suítes (que usam `E2E_API_URL`).
- `npm run test:e2e:rf16` — roda somente a suíte RF16, com mock de API próprio.
- `npm run test:e2e:rf23` — roda somente a suíte RF23 (#346/#347), com mock de
  API e relógio controlado, sem backend.
- `npm run test:e2e:rf15` — roda somente a suíte RF15 (#373), relatório de SLA
  e gargalos, com mock de API próprio, sem backend.
- `npm run test:e2e:sla` — roda somente a suíte RF10 (#367), com mock HTTP e
  build de preview, sem backend.
- `npm run test:e2e:duplicate-triage` — roda a suíte da #418 (Status 19
  `Duplicada` como saída de Triagem), com mock HTTP stateful próprio, sem
  backend.
- `npm run test:e2e:ui` — UI mode das demais suítes.
- `npm run test:e2e:rf16:ui` — UI mode da suíte RF16.
- `npm run test:e2e:sla:ui` — UI mode da suíte RF10.

## RF16 (#271)

A suíte `tests/e2e/tracking-duplicates.spec.ts` precisa de um `/auth/me` no
server load do SvelteKit. Para não exigir backend e não disputar a porta dele,
o teste sobe um mock HTTP em `E2E_MOCK_API_URL` (padrão
`http://localhost:43171`) e o Playwright inicia o app com `PUBLIC_API_URL`
apontando para essa origem.

Variáveis:

- `E2E_MOCK_API_URL` — origem do mock de API do RF16; padrão
  `http://localhost:43171`. Precisa ser `localhost`/`127.0.0.1`, com porta
  explícita e livre.
- `E2E_FRONTEND_PORT` — porta do app; padrão `5173`.

O app sobe no mesmo host de `E2E_MOCK_API_URL` (por exemplo, `127.0.0.1`), para
que o cookie de sessão do fluxo autenticado continue same-site. A porta do mock
e a do app continuam independentes.

## RF23 (#346/#347)

A suíte `tests/e2e/session-idle.spec.ts` usa mock HTTP próprio (padrão
`http://localhost:43172`) e `page.clock` pausado, cobrindo aviso/continuar,
expiração com `reason=idle` e `returnTo`, e sincronização entre duas abas.
Não depende de backend nem de seed.

Variáveis:

- `E2E_RF23_API_PORT` — porta do mock de API; padrão `43172`.
- `E2E_RF23_FRONTEND_PORT` — porta do app; padrão `5199` (evita a porta 5173
  usada pelas demais suítes).

A suíte roda pelo `playwright.rf23.config.ts` e está explicitamente listada no
`testIgnore` do `playwright.config.ts` principal (junto com a suíte RF16), para
que `npm run test:e2e` não a colete com as portas/API erradas. O job `e2e` do
CI instala o Chromium uma vez e executa `npm run test:e2e:rf23` e depois a
suíte RF10.

## RF15 (#373)

A suíte `tests/e2e/sla-report.spec.ts` sobe um mock HTTP próprio (padrão
`http://localhost:43174`) que responde `/auth/me`, `/reports/sla` e
`/reports/sla.csv` com massa fictícia (o XLSX é gerado no navegador a partir do
CSV). O valor do cookie `session_id` escolhe o perfil (`gestor`,
`visualizador` ou `analista`). Cobre: seções e destaque do maior acúmulo,
período que muda só os tempos, categoria que muda tempos e acúmulo, 422 com
mensagem do servidor, janela com as mais antigas da linha aberta pelo número em
andamento (com e sem link para a fila), exportação CSV e XLSX pela janela de formato com
os filtros aplicados e bloqueio de perfil sem `reports:read`.

Variáveis:

- `E2E_RF15_API_PORT` — porta do mock de API; padrão `43174`.
- `E2E_RF15_FRONTEND_PORT` — porta do app; padrão `5198`.

A suíte roda pelo `playwright.rf15.config.ts` e está no `testIgnore` do
`playwright.config.ts` principal. O config também neutraliza `API_INTERNAL_URL`
e desliga os mocks internos de dev, para que um `.env` local não leve os fetches
para o backend real.

## RF10 (#367)

A suíte `tests/e2e/sla-policy.spec.ts` usa um mock HTTP stateful para `/auth/me`,
`/sla-policy`, `/sla-policy/timezones` e as rotas de versões, incluindo os fetches do `+page.server.ts`.
Roda sobre `npm run build && npm run preview` para desligar os mocks internos de
dev, que interceptariam as chamadas antes do servidor HTTP. O config também
neutraliza `API_INTERNAL_URL`, evitando que um `.env` redirecione os fetches SSR
para o backend real.

Variáveis:

- `E2E_SLA_API_URL` — origem do mock de API; padrão
  `http://localhost:43173`. Precisa ser `localhost`/`127.0.0.1`, com porta
  explícita.
- `E2E_SLA_FRONTEND_PORT` — porta do app; padrão `5174`. O host do app é
  derivado da origem da API para manter o cookie de sessão same-site.

A suíte está no `testIgnore` do `playwright.config.ts` principal e é executada
pelo `playwright.sla-policy.config.ts`; o mesmo job `e2e` do CI executa
`npm run test:e2e:sla` depois de `npm run test:e2e:rf23`.

As demais suítes usam `E2E_API_URL` (padrão `http://localhost:3000`), que pode
apontar para o backend real. A suíte RF16 é excluída do `playwright.config.ts`
principal e executada pelo `playwright.rf16.config.ts`.

## #418 — Triagem com Status 19 (`Duplicada`)

A suíte `tests/e2e/duplicate-triage.spec.ts` usa mock HTTP stateful próprio
(`tests/e2e/support/duplicate-triage.ts`) para `/auth/me`, `/portal-config`,
`/portal-config/statuses`, fila, detalhe interno, triagem e acompanhamento.
Cobre: oferta de `Duplicada` pelo catálogo, rascunho com `exitStatus: 19`,
conclusão enviando o id numérico, renomear/desativar o status em
`/configuracoes`, projeção interna/fila/acompanhamento e ausência da opção no
Mapeamento.

Variáveis:

- `E2E_DUPLICATE_API_URL` — origem do mock de API; padrão
  `http://localhost:43175`.
- `E2E_DUPLICATE_FRONTEND_PORT` — porta do app; padrão `5197`.

A suíte roda por `playwright.duplicate-triage.config.ts` (integra o job `e2e`
do CI) e está no `testIgnore` do `playwright.config.ts` principal.

## Decisões do RF16

- **Alta bloqueante:** ao concluir a Demanda com confiança alta, o modal
  “Possível duplicidade” abre com até 3 itens e as ações “Revisar minha
  solicitação” e “Criar mesmo assim”. A checagem roda uma vez; `none`, erro e
  `medium` inesperado avançam sem bloco.
- **Acompanhamento:** a seção “Possíveis duplicidades” só renderiza com
  confiança alta, mostra até 3 itens e inicia aberta em `<details>/<summary>`.
  Ela fica oculta em `none`, `medium`, erro e lista vazia, sem toast.
- **Salto pelo stepper:** um salto para as etapas 3/4 a partir da etapa 1 passa
  pela Demanda para validar o bloco e rodar a checagem; o destino é preservado
  enquanto o alerta daquela Demanda estiver ativo.
- **Mocks:** `MOCKS_ENABLED` fica `false` (default documentado em
  `docs/02-Arquitetura-Frontend.md`). As suítes RF16 usam route mocks do
  Playwright; o cenário padrão dos mocks de desenvolvimento é `none`. Para
  desenvolver com mocks de API, ligue o toggle localmente e não commite a
  mudança.
