# Integração local com o backend

**Arquivo:** `docs/06-Integracao-Backend-Local.md`

---

## 1. Objetivo

Rodar o frontend contra o backend real e o PostgreSQL local (em vez de mocks) para
desenvolvimento e validação ponta a ponta.

---

## 2. Topologia local

| Componente          | Porta | Onde           |
| ------------------- | ----- | -------------- |
| Frontend (Vite)     | 5173  | WSL Ubuntu     |
| Backend (Express)   | 3000  | WSL Ubuntu     |
| PostgreSQL (Docker) | 5436  | Docker Desktop |

> Nesta máquina as portas 5432, 5433 e 5434 já estão ocupadas por outros
> PostgreSQL nativos. Por isso o banco do backend é publicado em **5436**.

---

## 3. Configuração

### 3.1 Frontend (`.env`)

```env
PUBLIC_API_URL=http://localhost:3000
```

O cliente (`src/lib/api/client.ts`) envia `credentials: "include"` (cookie de
sessão `session_id`). Em SSR, o `hooks.server.ts` repassa o cookie do `load`.

### 3.2 Backend (`.env`, a partir de `.env.example`)

```env
DB_PORT=5436
CORS_ORIGINS=http://localhost:5173
```

A conta Admin Root nasce do seed a partir de `ADMIN_ROOT_EMAIL`,
`ADMIN_ROOT_PASSWORD` e `ADMIN_ROOT_NAME`.

---

## 4. Passos

1. Abrir o **Docker Desktop** (daemon ativo).
2. No WSL, usar **Node 24** (`nvm use 24`) — o Node do sistema pode ser o 18.
3. Subir o banco (no diretório do backend):
   `docker compose up -d --wait postgres`
4. Instalar dependências: `npm ci`.
5. Aplicar migrations e seeds: `npm run migrate:latest && npm run seed:run`.
6. Subir o backend: `npm run dev` (porta 3000).
7. Subir o frontend (raiz deste repositório): `npm run dev` (porta 5173).

> Atalho local do backend: `scripts/dev-local.sh` (`npm run dev:local`) executa os
> passos 3–6. Ele é mantido apenas localmente e não é versionado neste repositório.

---

## 5. Validação

- `GET http://localhost:3000/auth/me` sem cookie → `401` "Token não fornecido".
- `POST http://localhost:3000/auth/login` com a conta Admin Root → `200` + cookie.
- Abrir `http://localhost:5173`, fazer login e confirmar a fila com dados reais.

---

## 6. Encerrar

- Backend/frontend: `Ctrl+C` (ou encerrar o processo Node).
- Banco: `docker compose down` (mantém o volume) ou `docker compose down -v`
  (apaga os dados).

---

## 7. Notas

- As alterações feitas no backend são **locais** e não fazem parte deste
  repositório nem de um PR do frontend.
- Credenciais reais nunca entram no código; o `.env` é ignorado pelo Git.
