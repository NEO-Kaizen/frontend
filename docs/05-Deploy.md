# Deploy do frontend

Este documento descreve a publicação do frontend SvelteKit com `adapter-node`, atrás de um proxy
reverso, em dois ambientes (staging e produção) na mesma VM. A publicação é feita por CD no GitHub
Actions: o runner monta o artefato, conecta na VPN, envia o pacote por SSH e o `deploy.sh` aplica no
diretório da aplicação. Não há Docker, não há build na VM e nenhum passo usa `sudo`.

## Topologia

```text
GitHub homolog ── CI ──► CD staging   ──┐
GitHub main    ── CI ──► CD produção  ──┤
                                        └─ OpenVPN + SSH + scp + deploy.sh
                                                 │
navegador ── HTTPS ──► proxy externo ──┬─ /server03/*      → 10.10.0.203:4174 (frontend)
                                       └─ /server03/api/*  → 10.10.0.203:4189
                                                                └─ /api/ → 127.0.0.1:3000

navegador ── VPN ────► Nginx 10.10.0.203:4193                     (staging)
                          ├── /api/               → 127.0.0.1:3001 (backend staging)
                          └── /server03-staging/  → 127.0.0.1:4194 (frontend staging)
```

Em produção o processo do frontend escuta em `127.0.0.1:4174` e é o que o proxy externo usa hoje
(`https://<host-publico>/server03/` responde 200). O vhost `:4189` atende `/api/` e um `/server03/`
que aponta para uma porta sem processo (responde 502) — ele não é usado pelo caminho público do
frontend e **não é alterado por este CD**.

O proxy externo remove o prefixo usado para selecionar a VM; quando o prefixo precisa chegar ao
frontend, o Nginx da VM o recompõe e o app é compilado conhecendo o mesmo base path.

## Ambientes

| Item                  | Produção                    | Staging                             |
| --------------------- | --------------------------- | ----------------------------------- |
| Branch                | `main`                      | `homolog`                           |
| Diretório             | `/home/deploy/NEO/frontend` | `/home/deploy/NEO/frontend-staging` |
| Unit (systemd --user) | `neo-frontend`              | `neo-frontend-staging`              |
| Porta da aplicação    | `4174` (verificado)         | `4194`                              |
| Entrada               | proxy externo `/server03`   | `<deploy-host>:4193`                |
| `BASE_PATH` (build)   | `/server03`                 | `/server03-staging`                 |
| Pasta (variable)      | `DEPLOY_PATH`               | `STAGING_DEPLOY_PATH`               |
| Porta (variable)      | `APP_PORT`                  | `STAGING_APP_PORT`                  |
| Base path (variable)  | `BASE_PATH`                 | `STAGING_BASE_PATH`                 |
| Smoke público         | `PUBLIC_PATH`               | `STAGING_PUBLIC_PATH`               |

`APP_PORT` precisa ser igual à porta que o processo usa hoje (`4174` em produção) e igual a `PORT` do
`.env`; o `deploy.sh` recusa o deploy quando os dois divergem. Trocar a porta exigiria mudar o proxy
externo, o que está fora deste repositório.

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

`.env` de produção (`/home/deploy/NEO/frontend/.env`, modo 600):

```dotenv
PUBLIC_API_URL=https://lab.alphaedtech.org.br/server03/api
API_INTERNAL_URL=http://127.0.0.1:3000
HOST=127.0.0.1
PORT=4174
ORIGIN=https://lab.alphaedtech.org.br
BODY_SIZE_LIMIT=20M
SHUTDOWN_TIMEOUT=10
```

`.env` de staging (`/home/deploy/NEO/frontend-staging/.env`, modo 600):

```dotenv
PUBLIC_API_URL=http://10.10.0.203:4193/api
API_INTERNAL_URL=http://127.0.0.1:3001
HOST=127.0.0.1
PORT=4194
ORIGIN=http://10.10.0.203:4193
BODY_SIZE_LIMIT=20M
SHUTDOWN_TIMEOUT=10
```

O `deploy.sh` falha no preflight quando falta `PORT` (ou quando ele diverge de `APP_PORT`),
`PUBLIC_API_URL` ou `API_INTERNAL_URL`. O segundo é obrigatório porque `handleFetch` lança quando a
API pública usa a mesma origem do app e não há URL interna configurada.

`SHUTDOWN_TIMEOUT=10` acompanha `TimeoutStopSec=20` do unit: o `adapter-node` espera 30s por padrão e
o systemd encerraria o processo antes.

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

`.github/workflows/deploy.yml` tem quatro jobs:

| Job       | O que faz                                                                                                                                                      |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verify`  | só em `pull_request` de `.github/**` ou `deploy/**`: actionlint, shellcheck e `deploy/deploy.test.sh`. Não usa segredo.                                        |
| `gate`    | resolve o alvo pela branch (`main` → produção, `homolog` → staging), exige SHA na branch, CI verde e, em produção, `adapter-node` no `package.json`.           |
| `package` | checkout do SHA, `npm ci`, `npm run check`, `npm run lint`, build com o `BASE_PATH` do alvo, `npm prune --omit=dev`, `tar` do artefato e upload. Sem segredos. |
| `deploy`  | baixa o artefato, instala e conecta o OpenVPN, configura SSH, envia `release.tgz`, executa o `deploy.sh` e publica o resumo. Usa os segredos do repositório.   |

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

Os units apontam para `%h/.nvm/versions/node/v24.21.0/bin/node`, que é o Node instalado na conta
`deploy`. O `.nvmrc` do repositório está em 24.22.3 e o CI usa essa versão; o artefato é JavaScript
puro, então qualquer 24.x executa o build (o preflight exige `24.*`). Se a conta passar a ter o patch
do `.nvmrc`, ajuste o `ExecStart`, reinstale o unit e rode `systemctl --user daemon-reload`.

### Nginx do staging (uma única vez, com sudo)

O vhost `<deploy-host>:4193` já encaminha `/api/` para o backend de staging. Falta trocar o
placeholder `503` do `location /` por:

```nginx
location /server03-staging/ {
    proxy_pass http://127.0.0.1:4194;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

location = / {
    return 302 /server03-staging/;
}
```

`proxy_pass` sem URI preserva `/server03-staging/...`, que é exatamente o que o build espera. Valide e
recarregue:

```bash
sudo cp /etc/nginx/sites-available/<vhost> /etc/nginx/sites-available/<vhost>.bak
sudo nginx -t && sudo systemctl reload nginx
```

Reverter é restaurar o `.bak` e recarregar. O CD nunca altera configuração de Nginx.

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
| var    | `STAGING_BASE_PATH`                         | `/server03-staging`                                          |
| var    | `STAGING_PUBLIC_PATH`                       | `http://10.10.0.203:4193/server03-staging/`                  |
| var    | `DEPLOY_PATH`                               | `/home/deploy/NEO/frontend`                                  |
| var    | `APP_PORT`                                  | porta do vhost `4189`                                        |
| var    | `BASE_PATH`                                 | `/server03`                                                  |
| var    | `PUBLIC_PATH`                               | `https://lab.alphaedtech.org.br/server03/`                   |

Como os segredos são do repositório, qualquer workflow do repositório consegue lê-los — inclusive um
`pull_request` adicionado numa branch não mergeada por alguém com permissão de escrita. O controle
passa a ser o acesso de escrita: trate quem pode dar push como quem tem a VPN. O `.github/CODEOWNERS`
marca os arquivos que leem os segredos, mas só vale com um ruleset que exija revisão de code owner.

### Operação

| Ação                          | Como                                                                                   |
| ----------------------------- | -------------------------------------------------------------------------------------- |
| Deploy automático de staging  | merge/push na `homolog` → CI verde → CD (`workflow_run`)                               |
| Deploy automático de produção | merge/push na `main` → CI verde → CD (exige `adapter-node` e as variables de produção) |
| Deploy manual de staging      | `gh workflow run deploy.yml --ref homolog -f target=staging`                           |
| Deploy manual de produção     | `gh workflow run deploy.yml --ref main -f target=production`                           |
| Rollback de staging           | `gh workflow run deploy.yml --ref homolog -f target=staging -f rollback=true`          |
| Rollback de produção          | `gh workflow run deploy.yml --ref main -f target=production -f rollback=true`          |

O `workflow_run` só dispara quando este arquivo existe na branch default (`main`); até o primeiro
merge na `main`, use o ensaio manual abaixo ou um `workflow_dispatch` a partir da `main`.

O workflow também se recusa a publicar quando o SHA não é o topo da branch ou quando a branch avançou
durante o run — evita publicar um commit que já foi substituído.

### Primeira publicação e cutover

**Staging** — o unit do backend de staging (`neo-backend-staging`) precisa estar ativo; sem ele,
`/api/` no vhost 4193 responde 502 e o login não funciona. Confira com
`systemctl --user is-active neo-backend-staging` e
`curl -fsS http://10.10.0.203:4193/api/portal-config`. Com o backend de pé e o vhost ajustado, o
frontend fica acessível em `http://10.10.0.203:4193/server03-staging/`.

**Produção** — hoje o processo em `127.0.0.1:4174` roda fora do systemd, na conta `desafio03`. O
primeiro deploy do CD só funciona depois que ele for encerrado, senão o unit falha com `EADDRINUSE`.
Para não deixar uma janela de indisponibilidade:

1. copie o release atual (`build/`, `node_modules/`, `package.json`, `package-lock.json`) para
   `/home/deploy/NEO/frontend` — precisa de `sudo`/conta `desafio03`, porque o diretório atual não é
   legível pelo `deploy`;
2. inicie `neo-frontend` e confirme o smoke em `http://127.0.0.1:4174/server03/`;
3. encerre o processo antigo;
4. rode o primeiro deploy do CD, que já encontra `.deploy-previous` e portanto tem rollback.

Sem o passo 1, o primeiro deploy (o release `homolog → main`) é que cria o `build/`, e a produção fica
fora do ar entre o `kill` e o fim do pipeline. O primeiro deploy de um ambiente sem esse preparo não
tem rollback, porque `.deploy-previous` só existe a partir do segundo.

## Checklist pós-deploy

1. `systemctl --user status neo-frontend --no-pager` (ou `neo-frontend-staging`) está `active`.
2. `cat ~/NEO/frontend/.deployed-sha` corresponde ao commit publicado.
3. Direto: `curl -fsS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:4174/server03/` (produção) ou
   `http://127.0.0.1:4194/server03-staging/` (staging) responde 200 ou 303.
4. Pelo proxy: `https://lab.alphaedtech.org.br/server03/` (produção) ou
   `http://10.10.0.203:4193/server03-staging/` (staging) responde 200 ou 303. O vhost do staging
   escuta no IP, não em `127.0.0.1`.
5. Abra `/server03/` (ou `/server03-staging/`) no navegador; assets devem carregar sem 404.
6. Acesse uma rota protegida deslogado: deve ir para `<base>/login?returnTo=...`.
7. Faça login e confirme que `returnTo` volta para a rota pedida; a sessão por cookie continua válida.
8. Em staging, confirme que o backend responde pelo mesmo vhost:
   `curl -fsS http://10.10.0.203:4193/api/portal-config > /dev/null`.
9. Verifique `journalctl --user -u neo-frontend -n 60 --no-pager` por 5xx.

## Rollback

| Nível             | Gatilho                                 | Efeito                                              |
| ----------------- | --------------------------------------- | --------------------------------------------------- |
| automático        | smoke falha depois do restart           | restaura `.deploy-previous`, reinicia e falha o job |
| manual, sem build | `workflow_dispatch` com `rollback=true` | restaura `.deploy-previous` e reinicia              |
| manual, com build | `workflow_dispatch` com `sha`           | deploy completo daquele commit                      |

O snapshot é consumido pelo rollback: dois rollbacks seguidos exigem um novo deploy no meio. O
primeiro deploy de um ambiente não tem `.deploy-previous`, portanto não tem rollback — para criar um
alvo antes da primeira publicação, copie o release atual para `.deploy-previous` com o arquivo
`.snapshot-complete`.

## Limitações

- O smoke cobre a raiz do app, não a API: `loadPortalConfig` cai nos defaults quando o backend falha,
  então a página responde 200 mesmo com a API fora. Verifique `/api/portal-config` no checklist.
- Há uma janela curta de indisponibilidade no restart, mesmo com `SHUTDOWN_TIMEOUT`.
- O rollback restaura apenas o artefato; não há banco nem migrations.
- O diretório da aplicação deixa de ser um checkout git após o primeiro deploy.
- O artefato não remove sobras antigas de `build/` e `node_modules/` que não existem no release novo
  (inofensivo, acumula poucos kilobytes).
- Staging só é acessível por VPN com `PUBLIC_API_URL` em `http`; se a API marcar cookie `Secure`, o
  login exige acesso HTTPS pelo proxy externo.
- Se o proxy externo mudar a origem pública do staging, atualize `PUBLIC_API_URL`, `ORIGIN` e o CORS do
  backend — e reinicie o serviço (não precisa rebuild, as duas variáveis são de runtime).

## Testes do pipeline

Antes de abrir PR:

```bash
bash deploy/deploy.test.sh          # parsing de argumentos em dry-run
shellcheck deploy/deploy.sh deploy/deploy.test.sh
npx prettier --check .
```

O job `verify` roda os mesmos testes em PRs que tocam `.github/**` ou `deploy/**`.
