# FE ATS Recruiter Portal

Portal do **Recruiter**.

Stack: TanStack Start/Router + Tailwind/shadcn (sem `@lovable.dev`); dados da API com React Query e formulários com React Hook Form.

**Jobs, Candidates, Applications e Job Templates** falam com `be-ats` via `/api`
(Bearer Ada/Ben, Idempotency-Key, If-Match). A fila de Applications de um Job
(`/jobs/:jobId/applications`) usa o **copiloto de seleção** via
`/selection-copilot` → `selection-copilot:3002` (sem Bearer no browser;
`delegatedRecruiterId` vai no corpo). Sem a task **start copiloto (seleção)**, o
chat da fila falha (proxy `ECONNREFUSED` / `ENOTFOUND`). O seletor de Actor demo
e o modo pesquisa (TCC) ficam no navegador.

O chat de criar vaga (`/assistant`, copiloto de criar vaga) saiu do portal em
outubro de 2026: não é mais o foco do TCC.

> Aceita **somente dados sintéticos**. Não use dados pessoais reais.

## Desenvolvimento

No Dev Container, o app roda no container **`frontend-recruiter`**:

```sh
docker compose exec frontend-recruiter npm ci
docker compose exec frontend-recruiter npm run dev   # task: start frontend (recruiter)
```

Backend precisa estar up + migrado + seeded (tokens Ada/Ben). Chat da fila de Applications precisa do copiloto de seleção na `:3002` (task
**start copiloto (seleção)**).

App: `http://127.0.0.1:5173` · proxy `/api` → `backend:3000` ·
`/selection-copilot` → `selection-copilot:3002`.

## Smoke (issue 03)

```sh
docker compose exec -e API_BASE_URL=http://backend:3000 frontend-recruiter \
  npx --yes tsx scripts/smoke-jobs-api.ts
```

## E2E (Playwright)

Requires frontend-recruiter + backend up (migrated + seeded). Same host as `verify front`
(workspace npm — not a separate Compose service). Chromium is baked into the
**workspace** image (`.devcontainer/Dockerfile`); rebuild that service after a
`@playwright/test` bump if Playwright reports a missing browser.

```sh
# task: e2e front (recruiter) — or:
env -u PLAYWRIGHT_BROWSERS_PATH npm run test:e2e --prefix fe-ats-recruiter-portal

# against published host port instead of Compose DNS:
PLAYWRIGHT_BASE_URL=http://127.0.0.1:5173 env -u PLAYWRIGHT_BROWSERS_PATH \
  npm run test:e2e --prefix fe-ats-recruiter-portal
```

Default baseURL is `http://frontend-recruiter:5173` (Compose DNS from workspace).
Covers Job materialization (blank / from-template / duplicate) and Application create
(when an open Job exists). Not part of `verify front`.

## Notas

- Produção Docker (`serve -s dist`) ainda **não** cobre Start/SSR.
