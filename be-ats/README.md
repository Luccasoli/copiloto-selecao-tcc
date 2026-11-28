# BE ATS

Base executável do backend ATS em Node.js 24, Fastify e PostgreSQL.

> Este backend aceita **somente dados sintéticos**. Ele não é adequado para
> dados pessoais reais nem para uso sujeito a requisitos regulatórios de
> conformidade. Identidades, e-mails e textos de demonstração são fictícios.

## Monorepo

Este app vive em `be-ats/` dentro do workspace ATS. O caminho recomendado de
desenvolvimento é abrir a **raiz do monorepo** no Dev Container (ver README na
raiz). O Compose e o Dev Container locais deste diretório seguem válidos para
trabalhar só no backend.

## Pré-requisito

Docker com Docker Compose é o único pré-requisito no host. As imagens de Node.js
e PostgreSQL têm versão e digest fixos. Node.js e npm no host não são
necessários.

## Limites operacionais

- A única limpeza destrutiva suportada é o **reset** integral do banco
  descartável (schema recriado a partir das migrações e, se desejado, do seed
  sintético). Não há exclusão seletiva nem anonimização.
- Registros de idempotência expiram automaticamente após **24 horas** e são
  removidos na próxima tentativa de reutilizar a chave.
- Startup da API nunca migra, reseta ou semeia implicitamente.

## Subir em 3 comandos

A API REST fica em `127.0.0.1:3000`. O mesmo processo Fastify expõe MCP
Streamable HTTP em **`POST /mcp`** (portal recruiter no REST; copiloto só
MCP). Probe, headers e dump OpenAPI:
[docs/onboarding/executar.md](docs/onboarding/executar.md)
([ADR 0009](docs/adr/0009-mcp-adapter-beside-http.md)).

O PostgreSQL de desenvolvimento fica em `127.0.0.1:5432` (e como
`postgres:5432` na rede Compose).

```sh
docker compose up -d postgres
docker compose --profile tools run --rm migrate
docker compose up backend
```

Em outro terminal:

```sh
docker compose exec backend npm run verify:health
```

Preferir Dev Container, seed, verify, demo ou cliente SQL (DBeaver)? Veja
[docs/onboarding/executar.md](docs/onboarding/executar.md).

## Documentação

- [Onboarding](docs/onboarding/README.md) — índice do caminho curto e do caminho longo
- [Como executar](docs/onboarding/executar.md) — host Compose, Dev Container, seed/reset, verify/demo/gates, `POST /mcp`
- [Arquitetura](docs/onboarding/arquitetura.md) — mapa do código (HTTP + MCP) e fluxo de uma ação
