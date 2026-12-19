# Documentação de domínio

O domínio do MAAT é compartilhado entre frontend e backend. As entrevistas de
domínio, o vocabulário canônico e os ADRs de domínio vivem apenas no repositório
`NEO-Kaizen/backend`.

## Onde ler

- **Glossário**: [GLOSSARY.md](https://github.com/NEO-Kaizen/backend/blob/main/GLOSSARY.md)
- **ADRs de domínio**: [docs/adr](https://github.com/NEO-Kaizen/backend/tree/main/docs/adr)
- **ADRs do frontend**: `docs/adr/` deste repositório, apenas para decisões
  específicas de UI/frontend.

Com os dois repositórios clonados lado a lado, prefira os caminhos locais
`../backend/GLOSSARY.md` e `../backend/docs/adr/`. Os links do GitHub são a
fonte canônica quando o backend não estiver disponível localmente.

## Antes de explorar, leia

- o glossário do backend para usar o vocabulário de domínio correto;
- os ADRs do backend que tocam a área em que você vai trabalhar;
- os ADRs do frontend quando a mudança envolver decisões de UI já registradas.

Se o backend não estiver clonado e não houver acesso aos links, prossiga e
sinalize a limitação em vez de inventar vocabulário ou decisões.

## Regras

- **Não crie `GLOSSARY.md` no frontend.** O glossário é único e vive no backend.
- **Não copie ADRs do backend.** Referencie-os pelo link ou pelo caminho local.
- Use os termos do glossário em títulos, hipóteses, nomes de teste e propostas
  de refatoração. Não derive para sinônimos que o glossário evita.
- Se um conceito de domínio não existir no glossário, sinalize a lacuna para o
  backend; não invente linguagem local.
- Decisões de domínio são registradas no backend. Decisões específicas de
  UI/frontend podem virar ADR em `docs/adr/` deste repositório.
- Se sua saída contradisser um ADR existente, exponha isso explicitamente em
  vez de sobrescrevê-lo em silêncio.

## Entrevistas de domínio

As entrevistas de domínio — quando o objetivo é mudar o glossário ou os ADRs de
domínio — acontecem no repositório backend. No frontend, a skill
`domain-modeling` serve para consultar e questionar o vocabulário; mudanças de
glossário e ADRs de domínio são feitas no backend.
