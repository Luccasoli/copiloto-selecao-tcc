# FE ATS Candidate Portal

Portal do **Candidate** (pessoa candidata): acesso por e-mail + OTP via **Candidate Access Session** (`be-ats`), candidatar-se a Job `open` via deep link, e acompanhar as próprias Applications.

Stack: TanStack Start/Router + Tailwind/shadcn (**sem** `@lovable.dev`).

**Wired:** Access Session; apply / create / list / detail. Store holds session + demo OTP only (D5).

> Aceita **somente dados sintéticos**. Não use dados pessoais reais.

## Desenvolvimento

Backend precisa estar up (portal Actor seed + capture de OTP). No Dev Container:

```sh
docker compose exec frontend-candidate npm ci
docker compose exec frontend-candidate npm run dev   # task: start frontend (candidate)
```

App: `http://127.0.0.1:5174` · proxy `/api` → `backend:3000`.

Deep link demo (seed): Job open estável `SEED_OPEN_JOB_ID` = `10000000-0000-4000-8000-000000000006` → `/apply/10000000-0000-4000-8000-000000000006` (CTA na home).
## Verify

```sh
# task: verify front (candidate)
npm run typecheck --prefix fe-ats-candidate-portal && npm run lint --prefix fe-ats-candidate-portal && npm test --prefix fe-ats-candidate-portal
```

## E2E (Playwright)

Against a running stack (backend + `frontend-candidate` on 5174). Same host as
`verify front` (workspace npm — not a separate Compose service). Chromium is
baked into the **workspace** image (`.devcontainer/Dockerfile`); rebuild that
service after a `@playwright/test` bump if Playwright reports a missing browser.

```sh
# task: e2e front (candidate) — or:
env -u PLAYWRIGHT_BROWSERS_PATH npm run test:e2e --prefix fe-ats-candidate-portal

# against published host port instead of Compose DNS:
PLAYWRIGHT_BASE_URL=http://127.0.0.1:5174 env -u PLAYWRIGHT_BROWSERS_PATH \
  npm run test:e2e --prefix fe-ats-candidate-portal
```

Default `baseURL` is `http://frontend-candidate:5174`. Setup cria um Job open via Actor seed (Ada); smoke cobre login OTP → apply → detail → home list.
