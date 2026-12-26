# Contrato de filtros da fila

## Query params

Os parâmetros abaixo se aplicam a `GET /queue`. Os filtros compartilhados com
as exportações CSV e XLSX excluem `monitoring` e a paginação.

<!-- prettier-ignore -->
| Param         | Tipo                                     | Default     | Semântica                                                                 |
| ------------- | ---------------------------------------- | ----------- | ------------------------------------------------------------------------- |
| `search`      | string (máx. 254)                        | —           | Busca textual em: protocolo, título da demanda, nome do processo, descrição, problema, resultado esperado, observações internas, nome e e-mail do solicitante. |
| `status`      | string                                   | —           | Status da solicitação. Mantém a semântica atual.                          |
| `priority`    | string                                   | —           | Prioridade. Mantém a semântica atual, incluindo `nenhum`.                 |
| `assigneeId`  | string                                   | —           | Responsável. Mantém a semântica atual, incluindo `unassigned`.            |
| `createdFrom` | `YYYY-MM-DD`                             | —           | Data inicial inclusiva; compara com `created_at` em **UTC**.              |
| `createdTo`   | `YYYY-MM-DD`                             | —           | Data final inclusiva; compara com `created_at` em **UTC**.                |
| `department`  | string (trim, máx. 200)                  | —           | Departamento do solicitante; comparação sem diferenciar maiúsculas.       |
| `sortBy`      | `createdAt` \| `priority` \| `status` \| `protocol` | `createdAt` | Campo de ordenação.                                                       |
| `sortOrder`   | `asc` \| `desc`                          | `desc`      | Direção da ordenação.                                                     |
| `monitoring`  | `stopped` \| `overdue` \| `indeterminate` | —        | Sinais RF01; aplicado ao universo autorizado antes da paginação. `attention` foi descontinuado. |

## Opções da interface × contrato técnico (`monitoring`)

A interface homologada da fila apresenta três opções no filtro de monitoramento:

| Opção na interface | Efeito no parâmetro `monitoring`                  |
| ------------------ | ------------------------------------------------- |
| `Todos`            | valor `all` (o parâmetro é omitido da requisição) |
| `Paradas`          | `stopped`                                         |
| `Atrasadas`        | `overdue`                                         |

`GET /queue` também aceita `indeterminate` pela URL. Todos mantém os casos
indeterminados, sujeitos aos demais filtros e à custódia. Sem publicação,
`stopped` continua disponível e os filtros `overdue` e `indeterminate` retornam
HTTP 503 para quem tem acesso. As exportações `GET /reports/requests.csv` e
`GET /reports/requests.xlsx` rejeitam `monitoring`. O diálogo Excel não envia
esse parâmetro, portanto a exportação pode abranger mais itens que a lista.

## Autorização e custódia

A fila e suas métricas usam `queue:read` com `assigned` ou `all`. O backend
aplica o escopo da sessão. O frontend não compara nomes de perfil. Na matriz
padrão, Analista tem `assigned`, Visualizador e Administrador têm `all` e
Solicitante não recebe acesso interno por autoria. Perfis personalizados
seguem suas concessões. A leitura não concede intervenção nem `queue:export`.

Em `assigned`, a fila pode incluir o responsável apenas pelo mapeamento.
A publicação verifica a responsabilidade pela solicitação. Nesse recorte, a
linha pode estar visível com prazo indeterminado e sem aviso daquele protocolo.
A Home administrativa reutiliza a tabela com o monitoramento oculto.

## Envelope de `GET /queue`

Além de `data`, `page`, `pageSize`, `total`, `totalPages` e `assignees`, a resposta inclui:

- `departments: string[]` — departamentos distintos **globais** (não dependem dos filtros nem da paginação), já ordenados.

`departments` é **obrigatório** no contrato. Durante a transição, enquanto o backend não retornar o campo, o frontend tolera a ausência e renderiza apenas a opção "Todos" no filtro de departamento.

## Monitoramento por item

Em `data[]`, `monitoring` pode estar ausente ou ser `null`, inclusive em itens
terminais. Isso não indica prazo em dia. Quando presente, o objeto contém:

- `entryOrder` (ordem de entrada), `lastActivityAt` (data e hora da atividade),
  `ageMilliseconds` e `idleMilliseconds` (durações em milissegundos).
- `isStopped`, verdadeiro quando a solicitação aberta excede o limite de
  inatividade. A parada independe do atraso. `requiresAttention` é o sinal
  individual de parada ou atraso confirmado.
- `slaState` e `isSlaOverdue`. Em `valid`, o booleano indica se a classificação
  é `violado`. Em `indeterminate` (sem resultado aplicável) e `unavailable`
  (sem publicação), vale `null`. O cliente tolera a ausência de `slaState`.
- `slaClassification` opcional ou nula (`em-curso`, `no-limite`, `violado` ou
  `cumprido`) e `slaReasons` opcional ou nulo (lista de motivos com `code` e
  `label`, podendo incluir `stage` e `policyVersion`).

## Indicadores RF01 em `GET /queue/metrics`

Os cards usam `totalRequests`, `unassignedRequests`, `inProgressRequests`,
`overdueRequests` e `stoppedRequests`. Não há cards separados para os dois
contadores de prazo indeterminado ou indisponível.

- `overdueRequests` é a autoridade única de atraso: resultado válido e aplicável do motor de SLA. Pode ser `null` (indisponível), nunca convertido em zero.
- `slaOverdueRequests` é alias da mesma autoridade.
- `stoppedRequests`, `slaIndeterminateRequests` e `slaUnavailableRequests` distinguem parada, indeterminação e indisponibilidade.
- Não existe mais `attentionRequests` nem filtro `attention`.
- `desired_deadline` não é atraso de SLA.

## Regras

- Todos os filtros combinam com **AND**.
- Datas comparam `created_at` em UTC e são **inclusivas** nas duas pontas.
- A ordenação é aplicada **após** os filtros; a paginação é aplicada **após** a ordenação.
- Empates são sempre resolvidos por `protocol` **ascendente**.
- Em `sortBy=priority`, solicitações sem prioridade (`null`) ficam **sempre ao final**, em `asc` e em `desc`.
- Em `sortBy=status`, a ordenação usa `statuses.order_number` (ordem configurada no portal).
- Em `sortBy=protocol`, a comparação é **case-insensitive**.
- O frontend normaliza `createdFrom`/`createdTo` (trim e formato `YYYY-MM-DD`) e **troca** os valores quando o intervalo vem invertido antes de enviar, portanto **nunca envia intervalo invertido**. Ainda assim, o backend deve **rejeitar intervalo invertido com `400`** como defesa para outros consumidores.

## Exemplo

```text
GET /queue?search=di%C3%A1rias&status=Em%20triagem&department=Departamento%20Pessoal&createdFrom=2026-08-01&createdTo=2026-08-31&sortBy=priority&sortOrder=desc&page=1&pageSize=5
```

Exemplo de exportação CSV com filtros compartilhados:

```text
GET /reports/requests.csv?search=di%C3%A1rias&department=Departamento%20Pessoal&createdFrom=2026-08-01&createdTo=2026-08-31&sortBy=priority&sortOrder=desc
```

## Observação sobre `search`

O filtro `search` aceita no máximo 254 caracteres (o frontend ignora termos maiores em vez de truncá-los) e deve cobrir protocolo, título da demanda, nome do processo, descrição, problema, resultado esperado, observações internas, nome e e-mail do solicitante.
