# Como executar

No primeiro dia basta **subir a API e passar no health**. Seed, verify, demo e
gates ficam na [seção opcional](#além-do-primeiro-dia).

## Pré-requisitos

No host, o único pré-requisito é Docker com Docker Compose. Node.js e npm no
host não são necessários. O backend usa **somente dados sintéticos**; a API
nunca migra, reseta ou semeia no startup.

Limites operacionais (reset integral, idempotência 24h, etc.) estão no
[README](../../README.md).

## Escolher o caminho

Ambos usam o mesmo `docker-compose.yml` (`postgres` + `backend`):

| Caminho | Quando usar |
| --- | --- |
| **A — Host (Compose)** | Só Docker no host; sem Node local |
| **B — Dev Container** | Editar e rodar npm/tasks dentro do container `backend` |

## Host: subir a API

```sh
docker compose up -d postgres
docker compose --profile tools run --rm migrate
docker compose up backend
```

Em outro terminal:

```sh
docker compose exec backend npm run verify:health
```

`/health/live` verifica o processo; `/health/ready` exige PostgreSQL e a versão
esperada do schema.

A API REST fica em `127.0.0.1:3000` (MCP: `POST /mcp`, ver
[abaixo](#mcp-insomnia--curl)). O PostgreSQL de desenvolvimento fica em
`127.0.0.1:5432` no host e como `postgres:5432` na rede Compose — ver
[Cliente SQL](#cliente-sql-dbeaver-e-similares).

## Dev Container

1. Abra a pasta no Dev Container (serviço `backend`, `runServices: ["postgres"]`).
2. O `postCreateCommand` roda `npm ci` e `npm run db:migrate` (sem reset/seed).
3. Suba a API com a task **start backend** ou `npm run dev`.

### Tasks da IDE

Em `.vscode/tasks.json` da **raiz do workspace** existem `migrate`, `seed`,
`reset`, `start backend`, `start frontend (recruiter)`, `start copiloto`,
`verify` e `demo`. Elas assumem Node/npm no ambiente atual (tipicamente o
Dev Container do monorepo).

No Dev Container da raiz, `backend` e `job-creation-copilot` sobem com
`sleep infinity` — a API e o copiloto só escutam depois das tasks **start
backend** e **start copiloto**. Chat em `/assistant` precisa das duas (mais
o frontend recruiter).

A task **verify** / **verify backend** (`typecheck` + `lint` + `test`) **não**
é o mesmo que o profile Compose `verify` — sem `TEST_DATABASE_URL` a metade
postgres dos contract tests fica skipada, e faltam `gate:migrate-empty` e
`gate:openapi`. Use a task **verify:compose** / **verify backend (compose)**
para o profile completo.

## Cliente SQL (DBeaver e similares)

Credenciais do Postgres de **desenvolvimento** (sintéticas / inseguras por
desenho). Driver PostgreSQL; SSL desligado.

| Campo | No host (DBeaver) | Na rede Compose (Dev Container) |
| --- | --- | --- |
| Host | `127.0.0.1` | `postgres` |
| Port | `5432` | `5432` |
| Database | `ats` | `ats` |
| User | `ats` | `ats` |
| Password | `local-development-only` | `local-development-only` |

Não use o Postgres de `verify` / `demo` (tmpfs, senhas e nomes de DB
diferentes) para exploração do dia a dia.

Consulta rápida sem GUI:

```sh
docker compose exec postgres psql -U ats -d ats
```

## Seed e reset

Ordem canônica (o seed recusa banco que não esteja vazio):

```sh
docker compose --profile tools run --rm reset
docker compose --profile tools run --rm migrate
docker compose --profile tools run --rm seed
```

No Dev Container, use as tasks `reset` / `migrate` / `seed` após subir o ambiente.

Tokens sintéticos do seed (inseguros por desenho; constantes em
`src/demo/seed-constants.ts` — plaintext não é persistido, só hashes):

| Actor | Token |
| --- | --- |
| Ada Recruiter | `seed-token-ada-recruiter` |
| Ben Recruiter | `seed-token-ben-recruiter` |
| Catalog Automation | `seed-token-catalog-automation` |
| Job Creation Copilot Automation | `seed-token-job-creation-copilot` |

Ada: `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` (header `Delegated-Recruiter-Id`
em writes de automação no MCP).

## MCP (Insomnia / curl)

O mesmo listen `:3000` expõe Streamable HTTP em **`POST /mcp`**. Use POST com
JSON-RPC (`initialize`, `tools/list`, `tools/call`). **GET** sem sessão SSE
responde **405** — não trate `/mcp` como um GET de catálogo no Insomnia.

Headers:

| Header | Valor |
| --- | --- |
| `Authorization` | `Bearer` do Actor (Ada, Ben, ou copiloto) |
| `Accept` | `application/json, text/event-stream` |
| `Content-Type` | `application/json` |
| `Delegated-Recruiter-Id` | UUID da Ada — obrigatório em writes do Actor de automação |

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/list"
}
```

Dump do contrato MCP (OpenAPI 3.1, arquivo no repo — **não** há
`GET /openapi-mcp.json`):

```sh
npm run openapi:mcp
```

REST do portal continua em `GET http://127.0.0.1:3000/openapi.json` /
`npm run gate:openapi`.

## Além do primeiro dia

### Verify (Compose)

PostgreSQL isolado em tmpfs; typecheck, lint, testes, migração em banco vazio e
validação OpenAPI:

```sh
docker compose --profile verify run --rm verify
docker compose --profile verify down -v
```

Gates completos (verify + demo), só por containers:

```sh
sh scripts/verify-gates.sh
```

### Demo

Profile `demo`: Postgres descartável, migrate, seed e backend na imagem
`runtime` (endurecida). O script (`npm run demo`) é o gate HTTP da
[história operacional de simular-uso](simular-uso.md) (ADR 0003), com prólogo de contrato.
Depois:

```sh
docker compose --profile demo run --rm demo
docker compose --profile demo down -v
```

No Dev Container, com API + seed já no ar: `npm run demo`.

Walkthroughs de features de suporte e edge-cases (fora da história operacional /
ADR 0003), no mesmo estilo HTTP contra a API seedada:

```sh
npm run demo:job-templates
npm run demo:screening-answers
npm run demo:candidate-portal
npm run demo:edge-cases
```

### Comandos npm no container de desenvolvimento

```sh
docker compose run --rm backend npm run typecheck
docker compose run --rm backend npm run lint
docker compose run --rm backend npm test
docker compose run --rm backend npm run gate:openapi
docker compose run --rm backend npm run gate:simular-uso-anchors
```

### Logs e observabilidade

```sh
docker compose logs -f backend
docker compose --profile demo logs -f demo-backend
```

Logs Pino em JSON incluem `correlationId` e `operationId` quando disponíveis.
Credenciais, headers sensíveis, payloads e textos livres são omitidos ou
redigidos.

### Encerramento

`SIGINT` e `SIGTERM` fazem a API parar de aceitar requisições, drenar o que
está em andamento e fechar o pool PostgreSQL. Limite interno ≈ 10s; graça do
Compose ≈ 15s.

## Ver também

- Contrato HTTP / OpenAPI REST: `npm run gate:openapi` (validação do documento gerado).
- Contrato MCP / OpenAPI dump: `npm run openapi:mcp` → `openapi-mcp.json`.
- [Arquitetura](arquitetura.md) — mapa do código (HTTP + MCP) e fluxo de um comando.
