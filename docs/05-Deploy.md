# Deploy do frontend

Este documento descreve a publicação do frontend SvelteKit com `adapter-node`, atrás de um proxy
reverso, em dois ambientes (staging e produção) na mesma VM. A publicação é feita por CD no GitHub
Actions: o runner monta o artefato, conecta na VPN, envia o pacote por SSH e o `deploy.sh` aplica no
diretório da aplicação. Não há Docker, não há build na VM e nenhum passo usa `sudo`.

O staging publica **automaticamente** a cada push na `homolog` com CI verde. Produção é **manual**:
só publica por `workflow_dispatch` a partir da `main`.

## Topologia

```text
GitHub homolog ── CI ──► CD staging (automático)  ──┐
GitHub main    ── CI ──► (sem CD automático)       ─┤
GitHub main    ── workflow_dispatch ──► CD produção ┘
                                                      └─ OpenVPN + SSH + scp + deploy.sh

navegador ── HTTPS ──► proxy externo ──┬─ /server03/*           → Nginx :80 → 127.0.0.1:4174
                                       ├─ /server03/api/*       → Nginx :80 → 127.0.0.1:3000
                                       └─ /server03/staging/*   → Nginx :80 → 127.0.0.1:4194
                                                                    └─ /staging/api/* → 127.0.0.1:3001
```

O proxy externo remove o prefixo `/server03` antes de entregar a requisição ao Nginx da VM (chega como
`//staging/...`, e o `merge_slashes on` normaliza). O Nginx recompõe o prefixo de produção com
`rewrite ^/(.*)$ /server03/$1` e, para staging, troca `/staging/` por `/server03/staging/` via
`proxy_pass`. Cada app é compilado conhecendo o seu base path.

Em produção o processo escuta em `127.0.0.1:4174`. O vhost `:4189` atende `/api/` e um `/server03/`
que aponta para uma porta sem processo (502) — não é usado pelo caminho público e **não é alterado por
este CD**. O vhost `:4193` é a entrada de staging por VPN: `/api/` → 3001 e `/server03/staging/` → 4194
(também atende `/server03-staging/`, o base do build anterior, para permitir rollback).

## Ambientes

| Item                  | Produção                           | Staging                                    |
| --------------------- | ---------------------------------- | ------------------------------------------ |
| Branch                | `main`                             | `homolog`                                  |
| Disparo               | manual (`workflow_dispatch`)       | automático (`workflow_run` do CI)          |
| Diretório             | `/home/deploy/NEO/frontend`        | `/home/deploy/NEO/frontend-staging`        |
| Unit (systemd --user) | `neo-frontend`                     | `neo-frontend-staging`                     |
| Porta da aplicação    | `4174`                             | `4194`                                     |
| Entrada pública       | `https://<host-publico>/server03/` | `https://<host-publico>/server03/staging/` |
| `BASE_PATH` (build)   | `/server03`                        | `/server03/staging`                        |
| Pasta (variable)      | `DEPLOY_PATH`                      | `STAGING_DEPLOY_PATH`                      |
| Porta (variable)      | `APP_PORT`                         | `STAGING_APP_PORT`                         |
| Base path (variable)  | `BASE_PATH`                        | `STAGING_BASE_PATH`                        |
| Smoke público         | `PUBLIC_PATH`                      | `STAGING_PUBLIC_PATH`                      |

`APP_PORT` precisa ser igual a `PORT` do `.env`; o `deploy.sh` recusa o deploy quando os dois divergem.

## Variáveis de ambiente

Duas categorias, e a diferença importa:

| Variável                              | Quando vale | Consumidor                      |
| ------------------------------------- | ----------- | ------------------------------- |
| `BASE_PATH`                           | **build**   | `vite.config.ts` (`paths.base`) |
| `PUBLIC_API_URL`                      | runtime     | `$env/dynamic/public`           |
| `API_INTERNAL_URL`                    | runtime     | SSR (`$env/dynamic/private`)    |
| `HOST`, `PORT`                        | runtime     | `adapter-node`                  |
| `ORIGIN`                              | runtime     | CSRF e geração de URLs          |
| `BODY_SIZE_LIMIT`, `SHUTDOWN_TIMEOUT` | runtime     | `adapter-node`                  |

`BASE_PATH` é build-time: mudar exige novo build, não restart. Não o coloque no `.env` do servidor —
o pipeline o passa no build e o `deploy.sh` o usa apenas para montar a URL do smoke.

`PUBLIC_API_URL` é runtime, mas o **build** exige um valor qualquer: a análise pós-build do SvelteKit
importa o bundle do servidor e `src/lib/api/client.ts` lança quando a variável está ausente. Por isso o
job `package` define `PUBLIC_API_URL=http://127.0.0.1:3000` como placeholder; o valor real vem do
`.env` em runtime.

`.env` de produção (`/home/deploy/NEO/frontend/.env`, modo 600):

```dotenv
PUBLIC_API_URL=https://<host-publico>/server03/api
API_INTERNAL_URL=http://127.0.0.1:3000
HOST=127.0.0.1
PORT=4174
ORIGIN=https://<host-publico>
BODY_SIZE_LIMIT=20M
SHUTDOWN_TIMEOUT=10
```

`.env` de staging (`/home/deploy/NEO/frontend-staging/.env`, modo 600):

```dotenv
PUBLIC_API_URL=https://<host-publico>/server03/staging/api
API_INTERNAL_URL=http://127.0.0.1:3001
HOST=127.0.0.1
PORT=4194
ORIGIN=https://<host-publico>
BODY_SIZE_LIMIT=20M
SHUTDOWN_TIMEOUT=10
```

O `deploy.sh` falha no preflight quando falta `PORT` (ou quando ele diverge de `APP_PORT`),
`PUBLIC_API_URL` ou `API_INTERNAL_URL`. O segundo é obrigatório porque `handleFetch` lança quando a
API pública usa a mesma origem do app e não há URL interna configurada.

`SHUTDOWN_TIMEOUT=10` acompanha `TimeoutStopSec=20` do unit: o `adapter-node` espera 30s por padrão e
o systemd encerraria o processo antes.

## Dependência do backend para a RF01

O cliente deriva a URL de `GET /ws/sla-queue` de `PUBLIC_API_URL`, trocando
`http` por `ws` ou `https` por `wss`. O upgrade exige sessão válida, custódia de
`queue:read` e subprotocolo `sla-queue.v1`. O canal comunica pendências. A fila
relê os dados via HTTP e confirma as janelas após sucesso da listagem.

Os controles abaixo pertencem ao backend. Só o valor literal `true` habilita
cada opção. Ambos vêm desligados.

- `SLA_CURRENT_PRODUCER_ENABLED=true` inicia o produtor e a publicação, mesmo
  com `SLA_OPERATIONAL_ENABLED` desligada.
- Apenas `SLA_OPERATIONAL_ENABLED=true` habilita a publicação sem produzir novas
  avaliações. Sem resultado válido e aplicável, o prazo fica indeterminado.
- Com ambos desligados, o prazo fica indisponível. Parada, idade e inatividade
  continuam disponíveis. O canal ainda pode retomar e confirmar avisos
  persistidos. Um handshake bem-sucedido não comprova produção de avaliações.

Ver [contrato da fila](queue-filters-contract.md).

## Estrutura no host

O deploy é feito no lugar, sem releases paralelas nem symlinks:

```text
~/NEO/frontend/
├── build/            # substituído a cada deploy
├── node_modules/     # dependências de produção, substituídas a cada deploy
├── package.json
├── package-lock.json
├── .env              # configuração e URLs, preservado
├── .deployed-sha     # commit ativo
├── .deploy-staging/  # temporário durante a extração
├── .deploy-previous/ # release anterior, usada no rollback
└── .deploy-lock      # impede dois deploys simultâneos
```

O artefato contém exatamente `build/`, `node_modules/`, `package.json` e `package-lock.json`.
`node_modules` vai junto porque o `adapter-node` importa dependências de runtime (`chart.js`) fora do
bundle do servidor, e `package.json` é necessário para o Node tratar `build/` como ESM.

Como o deploy sobrescreve `package.json` e `package-lock.json`, o diretório deixa de ser um checkout
limpo. Não use `git pull` ali: o CD é a única fonte do código. Se quiser evitar confusão, remova o
`.git` do diretório após a primeira publicação.

## CD (GitHub Actions)

`.github/workflows/deploy.yml` tem três jobs:

| Job       | O que faz                                                                                                                                                                                    |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gate`    | resolve o alvo: `homolog` (CI verde) → staging; `workflow_dispatch` → alvo do input. Exige SHA no topo da branch, CI verde para aquele SHA e, em produção, `adapter-node` no `package.json`. |
| `package` | checkout do SHA, `npm ci`, `npm run check`, `npm run lint`, build com o `BASE_PATH` do alvo, `npm prune --omit=dev`, `tar` do artefato e upload. Sem segredos.                               |
| `deploy`  | baixa o artefato, instala e conecta o OpenVPN, configura SSH, envia `release.tgz`, executa o `deploy.sh` e publica o resumo. Usa os segredos do repositório.                                 |

A validação de mudanças em workflows e scripts de deploy fica em `.github/workflows/pipeline.yml`
(`Pipeline / verify`): roda em `pull_request` que toca `.github/workflows/**` ou `deploy/**`, com
actionlint, shellcheck e `deploy/deploy.test.sh`. Não usa segredo e não dispara jobs do CD.

O `deploy.sh` não fica armazenado na VM: o workflow o envia por SSH a cada execução, então roda sempre
a versão revisada do commit alvo.

### Pré-requisitos (uma única vez, no host)

```bash
# 1. diretórios da aplicação (como deploy)
mkdir -p ~/NEO/frontend ~/NEO/frontend-staging

# 2. .env de cada ambiente (modo 600), conforme a seção acima

# 3. units (a partir do repositório local)
scp deploy/neo-frontend.service deploy@<deploy-host>:.config/systemd/user/neo-frontend.service
scp deploy/neo-frontend-staging.service deploy@<deploy-host>:.config/systemd/user/neo-frontend-staging.service
ssh deploy@<deploy-host> 'systemctl --user daemon-reload && systemctl --user enable neo-frontend neo-frontend-staging'

# 4. confirmações
ssh deploy@<deploy-host> 'node -v; systemctl --user is-system-running; loginctl show-user deploy | grep Linger'
```

Os units apontam para `%h/.nvm/versions/node/v24.21.0/bin/node`, o Node instalado na conta `deploy`. O
`.nvmrc` está em 24.22.3 e o CI usa essa versão; o artefato é JavaScript puro, então qualquer 24.x
executa o build (o preflight exige `24.*`). Se a conta passar a ter o patch do `.nvmrc`, ajuste o
`ExecStart`, reinstale o unit e rode `systemctl --user daemon-reload`.

### Nginx (uma única vez, com sudo)

O proxy externo só roteia o prefixo `/server03`, então staging vive **dentro** dele, em
`/server03/staging/`. O vhost `:80` (`maat`) inclui um snippet dedicado:

```nginx
# /etc/nginx/snippets/frontend-staging.conf
location /staging/api/ {
    proxy_pass http://127.0.0.1:3001/;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;
    proxy_set_header Host <host-publico>;
    proxy_set_header X-Forwarded-Proto https;
    proxy_cookie_path / /server03/staging/;
}

location /staging/ {
    proxy_pass http://127.0.0.1:4194/server03/staging/;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header Host <host-publico>;
    proxy_set_header X-Forwarded-Proto https;
    proxy_redirect off;
    proxy_cookie_path / /server03/staging/;
}
```

E, dentro do `server { }` do vhost `:80`: `include /etc/nginx/snippets/frontend-staging.conf;`

As locations que fazem proxy para o **backend** (`/staging/api/` acima, o `/api/` de produção no
vhost `:80` e os `/api/` das entradas por VPN `:4189` e `:4193`) devem repassar o upgrade dos WebSockets da
Conversa (RF21, `GET /ws/conversation`) e da fila (RF01, `GET /ws/sla-queue`),
preservando a negociação do subprotocolo. Sem `Upgrade`/`Connection: upgrade` o Node nunca emite o
evento `upgrade` e quem responde ao handshake é o Express com 404. O `map` é definido **uma única
vez**, no contexto `http` (por exemplo em `/etc/nginx/conf.d/websocket-upgrade-map.conf`):

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}
```

Aplicação manual, com backup prévio do arquivo alterado: `sudo nginx -t && sudo systemctl reload
nginx`. Locations do **frontend** mantêm `proxy_set_header Connection "";`. Diagnóstico completo e
evidências por camada: NEO-Kaizen/backend#335.

`proxy_cookie_path` é obrigatório: staging e produção compartilham o host, então o `session_id` de
staging precisa de um `Path` próprio (`/server03/staging/`) para não sobrescrever a sessão de produção.

O vhost `:4193` é a entrada de staging por VPN:

| Caminho              | Destino                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------ |
| `/api/`              | `127.0.0.1:3001` (backend de staging, para teste direto)                                   |
| `/server03/staging/` | `127.0.0.1:4194` — build atual (`BASE_PATH=/server03/staging`)                             |
| `/server03-staging/` | `127.0.0.1:4194` — build anterior (`BASE_PATH=/server03-staging`), mantido para o rollback |
| `/`                  | 302 para `/server03/staging/`                                                              |

O `proxy_pass` do frontend é **sem URI** (`proxy_pass http://127.0.0.1:4194;`), que preserva o caminho
recebido. Com URI (`...:4194/`) o Nginx trocaria o prefixo e o app responderia 404, porque ele só conhece
o seu base path.

Rollback do Nginx: remover o `include` (ou restaurar o `.bak` do vhost) e `sudo nginx -t && sudo
systemctl reload nginx`. O CD nunca altera configuração de Nginx.

### Segredos e variables

Secrets e variables **do repositório** (Settings → Secrets and variables → Actions). O time não usa
Environments, então não há escopo por branch.

| Tipo   | Nome                                        | Conteúdo                                                     |
| ------ | ------------------------------------------- | ------------------------------------------------------------ |
| secret | `OVPN_CONFIG`                               | perfil do CI com `route-nopull`, rota `/32` e `auth-nocache` |
| secret | `SSH_PRIVATE_KEY`                           | chave dedicada do frontend                                   |
| secret | `SSH_KNOWN_HOSTS`                           | saída de `ssh-keyscan <deploy-host>`, conferida              |
| var    | `DEPLOY_HOST`, `DEPLOY_PORT`, `DEPLOY_USER` | `<deploy-host>`, `22`, `deploy`                              |
| var    | `STAGING_DEPLOY_PATH`                       | `/home/deploy/NEO/frontend-staging`                          |
| var    | `STAGING_APP_PORT`                          | `4194`                                                       |
| var    | `STAGING_BASE_PATH`                         | `/server03/staging`                                          |
| var    | `STAGING_PUBLIC_PATH`                       | `https://<host-publico>/server03/staging/`                   |
| var    | `DEPLOY_PATH`                               | `/home/deploy/NEO/frontend`                                  |
| var    | `APP_PORT`                                  | `4174`                                                       |
| var    | `BASE_PATH`                                 | `/server03`                                                  |
| var    | `PUBLIC_PATH`                               | `https://<host-publico>/server03/`                           |

Como os segredos são do repositório, qualquer workflow do repositório consegue lê-los — inclusive um
`pull_request` adicionado numa branch não mergeada por alguém com permissão de escrita. O controle
passa a ser o acesso de escrita: trate quem pode dar push como quem tem a VPN. O `.github/CODEOWNERS`
marca os arquivos que leem os segredos, mas só vale com um ruleset que exija revisão de code owner.

### Operação

| Ação                         | Como                                                                          |
| ---------------------------- | ----------------------------------------------------------------------------- |
| Deploy automático de staging | push na `homolog` → CI verde → CD (`workflow_run`, só `homolog`)              |
| Deploy manual de produção    | `gh workflow run deploy.yml --ref main -f target=production`                  |
| Deploy manual de staging     | `gh workflow run deploy.yml --ref homolog -f target=staging`                  |
| Rollback de staging          | `gh workflow run deploy.yml --ref homolog -f target=staging -f rollback=true` |
| Rollback de produção         | `gh workflow run deploy.yml --ref main -f target=production -f rollback=true` |

Push na `main` **não** dispara CD: produção só publica pelo `workflow_dispatch` acima, que exige o ref
`main` e CI verde para o SHA.

O `workflow_run` só dispara quando este arquivo existe na branch default (`main`); antes disso, use
`workflow_dispatch` ou o ensaio manual.

O workflow também se recusa a publicar quando o SHA não é o topo da branch ou quando a branch avançou
durante o run — evita publicar um commit que já foi substituído.

### Primeira publicação por ambiente

**Staging** — precisa do backend de staging ativo (`systemctl --user is-active neo-backend-staging`) e
do `CORS_ORIGINS` dele contendo a origem pública. Sem isso `/api/` responde 502 e o login não
completa. Depois do primeiro deploy, o frontend fica em `https://<host-publico>/server03/staging/`.

**Produção** — se a VM ainda roda o app fora do systemd, o primeiro deploy do CD exige que o processo
antigo seja encerrado (senão o unit falha com `EADDRINUSE`). Para não deixar janela de
indisponibilidade:

1. copie o release atual (`build/`, `node_modules/`, `package.json`, `package-lock.json`) para
   `/home/deploy/NEO/frontend` (precisa de `sudo`/conta dona do processo antigo);
2. inicie `neo-frontend` e confirme `http://127.0.0.1:4174/server03/`;
3. encerre o processo antigo;
4. rode o primeiro deploy (`target=production`), que já encontra `.deploy-previous` e tem rollback.

Sem esse preparo, o primeiro deploy cria o `build/` e não há rollback, porque `.deploy-previous` só
existe a partir do segundo.

## Checklist pós-deploy

1. `systemctl --user status neo-frontend --no-pager` (ou `neo-frontend-staging`) está `active`.
2. `cat ~/NEO/frontend/.deployed-sha` corresponde ao commit publicado.
3. Direto: `curl -fsS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:4174/server03/` (produção) ou
   `http://127.0.0.1:4194/server03/staging/` (staging) responde 200 ou 303.
4. Pelo proxy: `https://<host-publico>/server03/` ou `https://<host-publico>/server03/staging/`
   responde 200 ou 303. Por VPN, `http://10.10.0.203/` e `http://10.10.0.203/staging/`.
5. Abra o base path no navegador; assets devem carregar sem 404.
6. Acesse uma rota protegida deslogado: deve ir para `<base>/login?returnTo=...`.
7. Faça login e confirme que `returnTo` volta para a rota pedida; a sessão por cookie continua válida.
8. Em staging, confirme a API pelo mesmo host:
   `curl -fsS https://<host-publico>/server03/staging/api/portal-config > /dev/null`.
9. Verifique `journalctl --user -u neo-frontend -n 60 --no-pager` por 5xx.

## Rollback

| Nível             | Gatilho                                 | Efeito                                              |
| ----------------- | --------------------------------------- | --------------------------------------------------- |
| automático        | smoke falha depois do restart           | restaura `.deploy-previous`, reinicia e falha o job |
| manual, sem build | `workflow_dispatch` com `rollback=true` | restaura `.deploy-previous` e reinicia              |
| manual, com build | `workflow_dispatch` com `sha`           | deploy completo daquele commit                      |

O snapshot é consumido pelo rollback: dois rollbacks seguidos exigem um novo deploy no meio. O primeiro
deploy de um ambiente não tem `.deploy-previous`, portanto não tem rollback.

## Limitações

- O smoke cobre a raiz do app, não a API: `loadPortalConfig` cai nos defaults quando o backend falha,
  então a página responde 200 mesmo com a API fora. Verifique `/api/portal-config` no checklist.
- Há uma janela curta de indisponibilidade no restart, mesmo com `SHUTDOWN_TIMEOUT`.
- O rollback restaura apenas o artefato; não há banco nem migrations.
- O diretório da aplicação deixa de ser um checkout git após o primeiro deploy.
- O artefato não remove sobras antigas de `build/` e `node_modules/` que não existem no release novo.
- O caminho público de staging (`/server03/staging/`) vive dentro do prefixo de produção e depende de um
  `include` no vhost `:80`: se esse vhost for reescrito, o `include` precisa voltar.
- O login em staging depende do backend de staging publicado e com `CORS_ORIGINS` contendo a origem
  pública.

## Armadilhas de infraestrutura

### Limite de ~4 KB em headers de resposta

O proxy externo responde `502` quando o cabeçalho de resposta passa de ~4 KB. O SvelteKit emite um
`Link:` com os preloads da página (3,8–4,5 KB nas telas autenticadas), o que estoura o limite e derruba
`/fila`, `/usuarios` e `/historico-de-logs` — sem erro no log da aplicação, porque o app responde 200.

Sintoma: `200` direto em `127.0.0.1:<porta><base>/<rota>` e `502` pelo proxy, só nas rotas com mais
chunks.

O vhost precisava de duas correções, aplicadas em `maat` e `maat-vpn-staging`:

```nginx
proxy_buffer_size 16k;
proxy_buffers 8 16k;
proxy_busy_buffers_size 32k;
proxy_hide_header Link;
```

O primeiro grupo sobe o buffer do **nosso** Nginx (o default de 4 KB também derrubava a resposta). O
`proxy_hide_header Link` reduz a resposta de ~4,8 KB para ~283 bytes, que é o que o proxy externo
aceita. Trade-off: o browser perde as dicas de `modulepreload`; o backend não usa `Link` em nenhuma
resposta, então nada mais é afetado.

Diagnóstico:

```bash
curl -s -D - -o /dev/null -H 'Cookie: session_id=<sessão>' \
  http://127.0.0.1:4194/server03/staging/fila | wc -c   # > 4096 = risco
```

### Permissões do RBAC: bootstrap no backend

A matriz dos cinco perfis base **não** é do frontend e não deve ser semeada à mão. No backend ela é
aplicada por migration de dados, e a conta Admin Root é garantida no boot:

- `migrations/20261201120000_apply_base_profiles.js` (idempotente) aplica os 5 perfis, `is_root`, as
  flags de atribuição e a matriz de 37 chaves por perfil;
- `ensureAdminRootAccount()` (boot) cria/garante a conta única do Root a partir de `ADMIN_ROOT_*`;
- PR: [NEO-Kaizen/backend#256](https://github.com/NEO-Kaizen/backend/pull/256) (commit `0eb4acb`), que
  removeu os seeds `014_base_profile_permissions` e `015_admin_root_account`.

Sintoma em ambiente migrado antes desse bootstrap (ou enquanto o PR não entra): `profile_permissions`
vazio, API devolvendo `permissions: []`, UI escondendo tudo e guards negando — sem erro de rede.

Até o #256 chegar ao ambiente, a correção pontual é rodar o seed equivalente (repositório do backend,
com o `.env` do ambiente):

```bash
node node_modules/knex/bin/cli.js seed:run --env development --specific=014_base_profile_permissions.js
```

O `--env development` é obrigatório: com `NODE_ENV=production` no `.env`, o knex escolhe um ambiente
`production` que não existe no `knexfile.js`. Depois do #256 esse comando deixa de existir — a migration
reaplica o mesmo estado a cada deploy.

Estado esperado em qualquer um dos caminhos: 5 perfis (`Solicitante` 3, `Analista` 18, `Gestor` 14,
`Administrador` 37, `Admin Root` 37) e 109 concessões. Sem `ADMIN_ROOT_*` configurado, o perfil Root
existe mas fica sem conta — nenhuma ação root-only tem dono.

## Testes do pipeline

Antes de abrir PR:

```bash
bash deploy/deploy.test.sh          # parsing de argumentos em dry-run
shellcheck deploy/deploy.sh deploy/deploy.test.sh
npx prettier --check .
```

O workflow `Pipeline` (job `verify`) roda actionlint, shellcheck e `deploy/deploy.test.sh` em PRs que
tocam `.github/workflows/**` ou `deploy/**`; formatação e lint continuam no CI.
