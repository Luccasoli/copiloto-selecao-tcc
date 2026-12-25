#!/bin/bash
# Sobe os quatro serviços só na rede interna do dyno; o Caddy é a única porta ($PORT).
# Se qualquer um cair, o dyno reinicia.
export HOST=127.0.0.1
export PGSSLMODE="${PGSSLMODE:-no-verify}"   # o Postgres do Heroku exige SSL

(cd /app/be-ats && PORT=3000 node dist/bootstrap/main.js) &

(cd /app/agent-selection-copilot && PORT=3002 \
  ATS_MCP_URL=http://127.0.0.1:3000/mcp \
  COPILOT_AUTOMATION_BEARER=seed-token-selection-copilot \
  COPILOT_PROBE_RECRUITER_ID=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa \
  OPENAI_API_KEY="${GEMINI_API_KEY:-}" \
  OPENAI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/ \
  OPENAI_MODEL=gemini-3.8-flash \
  COPILOT_LLM_TEMPERATURE=0 COPILOT_LLM_SEED_SUPPORTED=false COPILOT_LLM_REASONING_EFFORT=none \
  OTEL_SDK_DISABLED=true \
  node dist/bootstrap/main.js) &

for portal in recruiter:5173 candidate:5174; do
  name="${portal%%:*}"; port="${portal##*:}"
  (cd "/app/fe-ats-$name-portal/dist/server" && PORT=$port \
    API_BASE_URL=http://127.0.0.1:3000 SELECTION_COPILOT_BASE_URL=http://127.0.0.1:3002 \
    srvx --prod -s ../client server.js) &
done

caddy run --config /app/Caddyfile --adapter caddyfile &

wait -n
exit 1
