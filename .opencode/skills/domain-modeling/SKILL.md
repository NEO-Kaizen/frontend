---
name: domain-modeling
description: Build and sharpen a project's domain model. Use when discussing codebase terminology, challenging terms against the backend GLOSSARY.md, or recording an ADR (domain ADRs in the backend repo; UI ADRs in the frontend repo).
---

Output language: Portuguese.

# Domain Modeling

## Escopo neste repositório

O domínio do MAAT é compartilhado entre os repositórios. A fonte de verdade vive
no backend:

- Glossário: https://github.com/NEO-Kaizen/backend/blob/main/GLOSSARY.md
- ADRs de domínio: https://github.com/NEO-Kaizen/backend/tree/main/docs/adr

Com os dois repositórios clonados lado a lado, use `../backend/GLOSSARY.md` e
`../backend/docs/adr/`. Veja `docs/agents/domain.md`.

As entrevistas de domínio acontecem apenas no backend. No frontend, esta skill
serve para consultar e questionar o vocabulário do domínio e para registrar
decisões específicas de UI/frontend. Ela **não cria** `GLOSSARY.md` nem ADRs de
domínio neste repositório.

Actively build and sharpen the project's domain model as you design. This is the
_active_ discipline: challenging terms, inventing edge-case scenarios, and
writing the glossary and decisions down the moment they crystallise. (Merely
_reading_ the backend `GLOSSARY.md` for vocabulary is not this skill: that's a
one-line habit any skill can do. This skill is for when you're changing the
model, not just consuming it.)

## During the session

### Challenge against the glossary

When the user uses a term that conflicts with the existing language in the
backend `GLOSSARY.md`, call it out immediately. "Your glossary defines
'cancellation' as X, but you seem to mean Y. Which is it?"

### Sharpen fuzzy language

When the user uses vague or overloaded terms, propose a precise canonical term.
"You're saying 'account': do you mean the Customer or the User? Those are
different things."

### Discuss concrete scenarios

When domain relationships are being discussed, stress-test them with specific
scenarios. Invent scenarios that probe edge cases and force the user to be
precise about the boundaries between concepts.

### Cross-reference with code

When the user states how something works, check whether the code agrees. If you
find a contradiction, surface it: "Your code cancels entire Orders, but you just
said partial cancellation is possible. Which is right?"

### Registrar termos no backend

When a domain term is resolved, register it in the backend `GLOSSARY.md`, not in
a local file. Don't batch these up: capture them as they happen. Use the format
in [GLOSSARY-FORMAT.md](./GLOSSARY-FORMAT.md) and follow
`docs/agents/domain.md`.

If you are working only in the frontend clone, propose the exact entry to the
user and ask them to apply it in the backend repository (or to run this skill
there). Do not create a frontend `GLOSSARY.md`.

The glossary should be totally devoid of implementation details. Do not treat it
as a spec, a scratch pad, or a repository for implementation decisions. It is a
glossary and nothing else.

### Offer ADRs sparingly

Only offer to create an ADR when all three are true:

1. **Hard to reverse**: the cost of changing your mind later is meaningful
2. **Surprising without context**: a future reader will wonder "why did they do
   it this way?"
3. **The result of a real trade-off**: there were genuine alternatives and you
   picked one for specific reasons

If any of the three is missing, skip the ADR. Use the format in
[ADR-FORMAT.md](./ADR-FORMAT.md).

Domain decisions belong to the backend `docs/adr/`. Frontend/UI decisions belong
to this repository's `docs/adr/`. When in doubt, record the decision where the
code that owns it lives.
