---
name: implement
description: 'Implement a piece of work based on a spec or set of tickets.'
disable-model-invocation: true
---

Implement the work described by the user in the spec or tickets.

O tracker é o GitHub de `NEO-Kaizen/frontend`; leia `docs/agents/issue-tracker.md`. Se o usuário passar uma referência de ticket, busque o ticket e sua spec, se houver, com `gh issue view <n> --comments` e informe o título antes de começar. Se a referência for ambígua, pergunte.

Antes de explorar o código, leia `docs/agents/domain.md` para usar o vocabulário do backend e respeitar os ADRs de domínio e os ADRs de UI do frontend.

Call the Skill tool with "tdd" where possible, at pre-agreed seams.

Run `npm run check` regularly, single test files regularly, and the full relevant test suite once at the end:

- `npm run check` para type-check do SvelteKit;
- `npm run lint` para Prettier e ESLint;
- `npm test` para os testes de comportamento;
- `npm run test:e2e` quando o fluxo tocado tiver cobertura E2E.

Once done, use o subagente `git-controller` para preparar e executar o commit na branch atual.

Then call the Skill tool with "code-review" to review all commits made in this session. Commit any fixes on top using o subagente `git-controller`. Não faça `git push` sem autorização explícita.
