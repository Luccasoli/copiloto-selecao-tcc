# Arquitetura

O BE ATS é um **monólito modular** em TypeScript. Mutações e leituras passam
pela mesma fachada de aplicação — `execute(command, context)` e
`query(request, context)`. O adapter HTTP, o adapter MCP e os testes usam
essa interface.

## Gancho de domínio

O sistema representa **uma organização**. **Recruiters** autenticados conduzem
o processo seletivo; **Candidates** são registros de domínio e **não** têm login
neste backend.

Cada **Job** organiza seus campos em **Job Sections** (Basics, Role details,
Location & work mode, Compensation, Requisition, Hiring team, Candidate form,
Hiring Process, Evaluation Rubric). O draft nasce só com **título**; as seções
são preenchidas em qualquer ordem por comandos/rotas por seção. O read model
expõe completeness por seção (`complete` | `incomplete` + `missingFields`).
**Open** só sucede quando todos os campos mandatórios estão completos
(`job_incomplete` caso contrário). Seções não-processo continuam editáveis após
o open, sem limpar campos mandatórios.

O **Hiring Process** (Stages ordenados) e a **Evaluation Rubric** (Criteria)
também entram nessa barra de completeness; a estrutura do processo congela na
primeira **Application**.

**Application Status** (`active`, `hired`, `rejected`, `withdrawn`) é distinto
da **Stage** atual. Só uma Application `active` muda de Stage; cada mudança
gera uma **Stage Transition** imutável (e, em geral, uma **Application
Decision**). Quem inicia a ação é um **Actor** (Recruiter ou automation), com
auditoria correlacionável.

Glossário completo: [GLOSSARY.md](../../GLOSSARY.md). Decisões de Job Sections:
[ADR 0001](../adr/0001-job-section-mutations-and-completeness.md),
[ADR 0002](../adr/0002-screening-questions-job-metadata-only.md)
(superseded),
[ADR 0006](../adr/0006-screening-answers-and-knockout-at-create.md). Histórico de
desenho: [mapa foundation](../especificacao/map.md).

## Mapa do código

Dependências apontam **para dentro**: adapters → application → domain. O
`bootstrap` só compõe e sobe o processo.

| Pasta | Papel |
| --- | --- |
| `src/bootstrap/` | Config, wiring Postgres + aplicação + HTTP (MCP monta no mesmo Fastify) |
| `src/domain/` | Regras puras por agregado |
| `src/application/` | `AtsApplication`, contratos, authz, ports de UoW |
| `src/adapters/http/` | Fastify, OpenAPI REST, ETags, problem details |
| `src/adapters/mcp/` | Streamable HTTP MCP (`POST /mcp`); tools 1:1 com `execute` / `query` |
| `src/adapters/postgres/` | Kysely, `TransactionManager`, migrate/seed/reset |
| `src/adapters/memory/` | Mesmos ports, estado em memória (testes) |
| `src/demo/` | Constantes de seed/demo (não é domínio) |

```mermaid
flowchart TB
  bootstrap[bootstrap]
  http[adapters/http]
  mcp[adapters/mcp]
  postgres[adapters/postgres]
  memory[adapters/memory]
  application[application]
  domain[domain]

  bootstrap --> http
  bootstrap --> postgres
  bootstrap --> application
  http --> mcp
  http --> application
  mcp --> application
  postgres --> application
  memory --> application
  application --> domain
```

## Onde colocar X

- Nova regra de Job, Application, etc. → `src/domain/<agregado>/`
- Novo comando ou query → contratos em `src/application/contracts/` + handler na fachada
- Autorização de operação → `src/application/authorization.ts`
- Nova rota HTTP (portal) → `src/adapters/http/` (e OpenAPI REST associado)
- Nova operação de domínio já vira tool MCP quando entra nos schemas de
  `execute` / `query`; `tools/list` filtra por `allowedOperations` do Actor
  ([ADR 0009](../adr/0009-mcp-adapter-beside-http.md)) — não inventar tool de
  especialista nem um segundo allowlist
- SQL / persistência → `src/adapters/postgres/` (não no domínio)
- Teste rápido sem Postgres → ports espelhados em `src/adapters/memory/`

## Fluxo: mover Application de Stage

Exemplo que atravessa HTTP, authz, unidade de trabalho, domínio e auditoria:

1. `POST /v1/applications/:applicationId/move` — `src/adapters/http/server.ts`
2. Identidade (Bearer) → contexto de execução (`build-execution-context`)
3. Exige `Idempotency-Key` e `If-Match` (ETag da Application)
4. `AtsApplication.execute` abre a UoW (`TransactionManager` em Postgres)
5. Idempotency `begin` → `assertAuthorized(..., "moveApplication")`
6. Carrega Application/Job; domínio `moveApplication` em `src/domain/applications/application.ts`
7. Persiste no mesmo UoW: application, stage transition e decision
8. Auditoria (`audit_entries`) + idempotency `complete`
9. Resposta 200 com `Operation-Id` e novo `ETag`

Arquivos-chave: `server.ts`, `create-ats-application.ts`, `transaction-manager.ts`,
`authorization.ts`, `domain/applications/application.ts`.

## Ver também

- [GLOSSARY.md](../../GLOSSARY.md) — glossário
- [Simular uso](simular-uso.md) — draft → Job Sections → open via HTTP
- [Mapa foundation](../especificacao/map.md) — decisões de desenho
- OpenAPI REST / `npm run gate:openapi` — contrato HTTP gerado (inclui exemplos de seções); ao vivo em `GET /openapi.json`
- OpenAPI MCP / `npm run openapi:mcp` — dump `openapi-mcp.json` (não há rota live equivalente)
- [ADR 0009](../adr/0009-mcp-adapter-beside-http.md) — MCP ao lado do HTTP, não sidecar
- `docs/adr/` — ADRs (Job Sections, Screening Questions, MCP, …)
- [Como executar](executar.md) — operação local, inclusive probe `POST /mcp`
