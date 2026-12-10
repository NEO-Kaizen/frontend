# Rodapé do portal (RF26)

**RF:** RF26 · **Status:** Implementado
**Arquivo:** `docs/rf26-footer.md`

---

## 1. Objetivo

Define o rodapé do portal MAAT Flow. O rodapé aparece de forma **completa** na
home de todos os perfis e no modo público, reunindo informações de uso e
créditos, e de forma **compacta** nas demais páginas internas.

---

## 2. Critério de aceite

> Footer com mais informações na tela de home de todos os perfis e no modo público.

---

## 3. Escopo e não escopo

### No escopo

- variantes `full` e `compact` no componente `Footer`;
- exibição completa na home administrativa e em todo o modo público;
- acesso rápido, dicas de uso e créditos de desenvolvimento;
- regra de atribuição de marca ("Powered by") para portais rebrandeados.

### Fora do escopo

- edição do conteúdo do rodapé pela tela de configurações;
- links ou textos diferentes por perfil;
- contato, redes sociais ou newsletter.

---

## 4. Variantes e onde aparecem

| Contexto                               | Layout / rota                                          | Variante           |
| -------------------------------------- | ------------------------------------------------------ | ------------------ |
| Modo público (visitante e solicitante) | `src/routes/(public)/+layout.svelte`                   | `full`             |
| Home administrativa                    | `src/routes/(admin)/+layout.svelte` em `/(admin)/home` | `full`             |
| Demais páginas administrativas         | `src/routes/(admin)/+layout.svelte`                    | `compact`          |
| Demais áreas autenticadas              | `<Footer />` sem prop (ex.: `redefinir-senha`)         | `compact` (padrão) |

O valor padrão de `variant` é `compact`, preservando o comportamento anterior de
qualquer consumidor que use `<Footer />` sem prop — por exemplo,
`src/routes/(app)/redefinir-senha/+page.svelte`.

---

## 5. Conteúdo da variante completa

- **Marca:** logo via `AssetImage` (claro/escuro e tinta da cor primária conforme
  `portalConfig.assets`), nome da plataforma e uma frase curta sobre o portal.
- **Acesso rápido:** links para abertura, acompanhamento e acesso administrativo,
  sempre com `resolve()`.
- **Informações importantes:** dicas de uso — guardar o protocolo, anexar os
  documentos e indicar até três preferências de horário.
- **Desenvolvedores:** crédito "Desenvolvido pela Turma 8 Kaizen — Alpha EdTech".
- **Barra inferior:** `© {ano} {platformName}. Todos os direitos reservados.` e,
  quando o portal é rebrandeado, `Powered by MAAT Flow`.

O componente não faz requisição: lê `page.data.portalConfig` (SSR-consistente).

---

## 6. Regras

- O rodapé completo exibe `Powered by MAAT Flow` **apenas** quando
  `platformName !== 'MAAT'` (portal rebrandeado).
- Todos os links internos usam `resolve()`.
- As cores vêm dos tokens do Design System; espaçamentos e tamanhos usam os
  tokens existentes sempre que possível.
- O rodapé compacto reproduz o visual anterior (marca, copyright e créditos).

---

## 7. Acessibilidade

- `nav` e `section` rotulados por `aria-labelledby`, com títulos `h2`.
- Listas com `role="list"` para manter a semântica com `list-style: none`.
- Foco visível nos links (`:focus-visible`).
- `prefers-reduced-motion` desativa a transição dos links.
- Contraste e cores vindos dos tokens (claro/escuro).

---

## 8. Responsividade

- **≤ 900px:** as colunas do rodapé completo passam de 4 para 2.
- **≤ 768px:** o rodapé compacto empilha em uma coluna e os textos centralizam.
- **≤ 640px:** o rodapé completo passa para uma coluna; a barra inferior centraliza.

---

## 9. Arquivos

| Arquivo                                   | Responsabilidade                                              |
| ----------------------------------------- | ------------------------------------------------------------- |
| `src/lib/components/layout/Footer.svelte` | Componente do rodapé com as variantes `full`/`compact`.       |
| `src/routes/(public)/+layout.svelte`      | Renderiza `<Footer variant="full" />` no modo público.        |
| `src/routes/(admin)/+layout.svelte`       | Usa `full` em `/(admin)/home` e `compact` nas demais páginas. |

---

## 10. Critérios de aceite

- [x] Rodapé completo na home de todos os perfis (incluindo a home administrativa).
- [x] Rodapé completo em todo o modo público.
- [x] Demais páginas internas mantêm o rodapé compacto, sem regressão.
- [x] Atribuição "Powered by MAAT Flow" apenas em portais rebrandeados.
- [x] Layout responsivo e acessível.

---

## 11. Validação

```bash
npm run format
npm run lint
npm run check
npm run build
```

- `format`: sem alterações de conteúdo no escopo do footer.
- `lint`: sem erros.
- `check`: 0 erros; 3 warnings pré-existentes em
  `src/routes/(admin)/fila/[protocolo]/components/AssignAction.svelte`
  (seletores CSS não utilizados, fora do escopo).
- `build`: concluído com sucesso.
- O projeto não possui script `test` no `package.json`.

---

## 12. Como evoluir

- Novos links ou dicas entram nos arrays `quickLinks`/`usageTips` do componente.
- Novos contextos que devam usar o rodapé completo passam `variant="full"`
  explicitamente no layout correspondente.
- Conteúdo editável pelo admin deve nascer em `portalConfig`, não em texto fixo.
