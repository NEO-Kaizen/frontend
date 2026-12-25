# Labels de triagem

As skills falam em termos de cinco funções canônicas de triagem. Este repositório
usa um label de estado no GitHub (`pronto-para-agente`); as outras funções são
representadas pelo estado da issue ou por um comentário de triagem.

| Função canônica   | Representação no `NEO-Kaizen/frontend`                                |
| ----------------- | --------------------------------------------------------------------- |
| `needs-triage`    | Issue aberta sem label de estado e sem nota de triagem                |
| `needs-info`      | Comentário de triagem com as perguntas pendentes; sem label de estado |
| `ready-for-agent` | Label `pronto-para-agente`                                            |
| `ready-for-human` | Issue sem `pronto-para-agente` + comentário de triagem pedindo humano |
| `wontfix`         | Issue fechada com comentário de justificativa                         |

Os labels de categoria `bug` e `enhancement` continuam sendo usados para
classificar a issue. O único label de **estado** de triagem disponível hoje é
`pronto-para-agente`.

O label `pronto-para-humano` ainda não existe no repositório. Enquanto ele não
for criado, represente `ready-for-human` pelo comentário de triagem e pela
ausência de `pronto-para-agente`. Se o label for criado no futuro, atualize esta
tabela e a skill `triage`.

O label `wontfix` existe no GitHub, mas a representação canônica da decisão é o
fechamento com comentário de justificativa. O label pode acompanhar o
fechamento, mas não substitui a justificativa.
