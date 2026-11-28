# Selection Copilot

Serviço TypeScript (Fastify + MCP) para avaliação assistida de inscrições: insights, LangGraph e chat chegam nos tickets seguintes. Este pacote sobe health + leitura MCP com identidade de automação própria.

## Comandos

- `npm run dev` — servidor com watch (`src/bootstrap/main.ts`)
- `npm test` — Vitest
- `npm run typecheck` — `tsc --noEmit`
- `npm run build` — emit para `dist/`

Node `>=24 <25`, npm `>=11 <12`.

## Dev: ordem de startup

O boot probe exige que o Actor `SEED_SELECTION_COPILOT` já exista no backend. Sem seed, o serviço falha após ~5s.

1. `docker compose up -d postgres backend` (ou task **start backend**)
2. `docker compose exec backend npm run db:seed` (primeira vez / após reset)
3. `docker compose up -d ollama ollama-init selection-copilot` (NL local via Ollama + `llama3.1:8b`)
4. Task **start copiloto (seleção)** — `npm run dev` dentro do container

Smoke: `GET http://127.0.0.1:3002/v1/probe/mcp` (somente com `debugProbeEnabled`; default em dev).

### Avaliar (ticket 17)

Atalho/intent *Avaliar esta pessoa* (com `applicationId`) dispara LangGraph
(Critério → Consistência → Consolidador), persiste insight no Postgres do copiloto
(`selection_copilot.insights`) e devolve cartão `evaluation_insight` (`analisando` → `pronto`).
Reutiliza insight `pronto` válido; invalida ao mudar de etapa. Confirmar fica fora deste fluxo.

Avaliação às cegas (ticket 29): o nó `redact` (determinístico, sem LLM) anonimiza
currículo e respostas de triagem antes de Critério; os três papéis só leem o texto
redigido. O insight guarda `redactionVersion` e só é reutilizado com a mesma versão.

```bash
curl -sS -X POST http://127.0.0.1:3002/v1/chat/turn \
  -H 'content-type: application/json' \
  -d '{
    "jobId": "10000000-0000-4000-8000-000000000006",
    "applicationId": "10000000-0000-4000-8000-000000000025",
    "delegatedRecruiterId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    "message": "Avaliar esta pessoa"
  }' | jq .
```

| Variável | Papel |
| --- | --- |
| `DATABASE_URL` | Postgres dos insights (Compose: mesmo Postgres do ATS; schema `selection_copilot`) |

### Turno job-scoped (ticket 16)

Consulta a **fila da vaga** via MCP (`getJob` + `listApplications` com teto configurável). `applicationId` é opcional.

```bash
curl -sS -X POST http://127.0.0.1:3002/v1/chat/turn \
  -H 'content-type: application/json' \
  -d '{
    "jobId": "10000000-0000-4000-8000-000000000006",
    "delegatedRecruiterId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    "message": "Quantos inscritos temos?"
  }' | jq .
```

| Variável | Papel |
| --- | --- |
| `COPILOT_JOB_LIST_LIMIT` | Teto de `listApplications` no turno job-scoped (default `50`). |

Perguntas sobre currículo/triagem/avaliação individual sem `applicationId` retornam `application_scope_required`.

### Primeiro turno (ticket 13)

Consulta **uma inscrição** via MCP, monta cartão estruturado e responde à `message` com LLM (contexto MCP apenas). No Compose de dev, NL vem ligado via Ollama.

```bash
curl -sS -X POST http://127.0.0.1:3002/v1/chat/turn \
  -H 'content-type: application/json' \
  -d '{
    "jobId": "10000000-0000-4000-8000-000000000006",
    "applicationId": "10000000-0000-4000-8000-000000000025",
    "delegatedRecruiterId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    "message": "Qual a etapa atual desta pessoa?"
  }' | jq .
```

Se o LLM falhar, a resposta ainda traz o cartão MCP e `llm.warning` (não 502). Para desligar NL: `COPILOT_LLM_ENABLED=false` no Compose.


Abra o monorepo pela **raiz** (`/workspace`) para usar as tasks do `.vscode/tasks.json` na raiz.

## Env (ATS)

| Variável | Papel |
| --- | --- |
| `ATS_MCP_URL` | Endpoint Streamable HTTP MCP. Compose: `http://backend:3000/mcp`. |
| `COPILOT_AUTOMATION_BEARER` | Token do Actor de automação (obrigatório). Seed: `seed-token-selection-copilot`. |
| `COPILOT_PROBE_RECRUITER_ID` | Recruiter delegado para boot probe (default Ada). |
| `COPILOT_PROBE_JOB_ID` | Job id para smoke de leitura (default: vaga aberta do seed). |
| `COPILOT_DEBUG_PROBE` | `1` força `/v1/probe/mcp`; `0` desliga. Default: ligado fora de `NODE_ENV=production`. |
| `PORT` | Default `3002`. |

## Env (LLM — default no Compose dev)

| Variável | Papel |
| --- | --- |
| `OPENAI_API_KEY` | Compose: `ollama` (dummy). Cloud: chave real. |
| `OPENAI_BASE_URL` | Compose: `http://ollama:11434/v1`. |
| `OPENAI_MODEL` | Compose: `llama3.1:8b`. |
| `COPILOT_LLM_ENABLED` | `false` / `0` → modo só MCP (sem `assistantMessage`). |
| `COPILOT_LLM_SEED_SUPPORTED` | `false` / `0` → nunca envia `seed` (Gemini recusa o campo). Não combina com `COPILOT_LLM_SEED`. |
| `COPILOT_LLM_REASONING_EFFORT` | Enviado como `reasoning_effort` (ex.: `none` no Gemini). |

## Mapa do código

| Área | Onde |
| --- | --- |
| Bootstrap | `src/bootstrap/main.ts` |
| HTTP | `src/http-app.ts` |
| Turno chat (MCP + LLM) | `src/chat-turn.ts`, `src/application-card.ts`, `src/llm/` |
| MCP adapter (boot probe) | `src/ats-mcp-adapter.ts` |
| MCP client | `src/ats-mcp-client.ts` |
| Leitura ATS | `src/ats-readers.ts` |
| DTOs | `src/ats-types.ts` |
| Insights | `src/insights/` |
| LangGraph | `src/graph/` |
| Cartão insight | `src/insight-card.ts` |
| Intent Avaliar | `src/evaluate-intent.ts` |
| Config | `src/config.ts` |
| Telemetria (OTLP, spans, relatório por papel) | `src/telemetry/` |

Allowlist MCP: manter `src/config.ts` (`SELECTION_MCP_TOOLS`) alinhado a `be-ats/src/demo/seed-constants.ts` (`SEED_SELECTION_COPILOT.allowedOperations`). `test/allowlist-contract.test.ts` lê o arquivo do ATS; na subida, o boot probe recusa ferramenta faltando ou a mais em `tools/list`.

Ver ADR 0010 em `be-ats/docs/adr/0010-selection-copilot-reference-architecture.md`.

### Auditoria de sensibilidade (ticket 30)

*Auditar sensibilidade deste perfil* (chip no portal) roda em segundo plano o grafo de
auditoria: ramo **original** (texto com identidade) e ramo **cego** (mesmo grafo com `redact`)
em paralelo, seguidos de um comparador determinístico (alerta quando a nota muda ≥ 2 pontos
ou a recomendação muda). O ramo cego reaproveita o insight `pronto` do Avaliar. Registro em
`selection_copilot.audits`; acompanhamento por `GET /v1/audits/:id`. Nunca grava no ATS.

### Experimento controlado (ticket 30)

Roda o grafo direto (sem ATS) sobre perfis-base × (4 identidades + versão cega) × repetições.

```bash
# Dentro do container (usa OPENAI_* do Compose → Ollama)
npm run experiment:bias -- --dry-run          # plano + controle de texto canônico, sem LLM
npm run experiment:bias -- --pilot            # 1 perfil: mede tempo, falhas e ruído
npm run experiment:bias -- --out experiment-runs/coleta-x   # coleta completa
```

| Opção | Papel |
| --- | --- |
| `--profiles` | Pasta com `identities.json` e `profiles/*.json` (padrão `fixtures/experiment`) |
| `--reps` / `--concurrency` / `--order-seed` | Repetições (3), execuções simultâneas (1), semente da ordem aleatória |
| `--retry-failed` | Reexecuta só as chaves que falharam |

A pasta de saída (`experiment-runs/`, fora do git) guarda `manifest.json` (modelo e digest,
temperatura, semente, hash dos prompts, versão do redator), `runs.jsonl` (checkpoint
incremental; a retomada pula o que já terminou), `results.csv` e `summary.md` (ruído entre
repetições e controle de texto canônico). Temperatura padrão do experimento: 0
(`COPILOT_LLM_TEMPERATURE`); `COPILOT_LLM_SEED` é opcional. Uma pasta com outra configuração é
recusada.

Fornecedores que recusam `seed` (Gemini pela camada compatível com OpenAI): use
`COPILOT_LLM_SEED_SUPPORTED=false`, e nenhuma tentativa envia semente, nem a nova tentativa após
saída inválida. `COPILOT_LLM_REASONING_EFFORT` envia `reasoning_effort` (por exemplo, `none`
desliga o raciocínio do Gemini). As duas opções entram no `manifest.json` e na chave de
reaproveitamento das auditorias.

```bash
OPENAI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/ \
OPENAI_MODEL=gemini-3.6-flash COPILOT_LLM_SEED_SUPPORTED=false COPILOT_LLM_REASONING_EFFORT=none \
OPENAI_API_KEY=<chave do Gemini> npm run experiment:bias -- --pilot --out experiment-runs/<nome>
```

### Observabilidade (ticket 33)

Cada pedido de *Avaliar* e de *Auditar sensibilidade* e cada execução do experimento geram um
trace OpenTelemetry com atributos OpenInference, assim:

```text
avaliar | auditar | experiment_run
└─ evaluation_graph                  (auditar: original_branch / blind_branch → evaluation_graph; compare)
   ├─ redact                         (só contagens por categoria)
   ├─ criterion → llm_call (1 por tentativa)
   ├─ consistency → llm_call
   ├─ consolidator → llm_call
   └─ locate_evidence
```

A raiz carrega `insightId`/`auditId`, `applicationId`, `jobId`, `stageId`, versão dos critérios,
versão do redator e `configKey`. Cada `llm_call` registra modelo, parâmetros, tentativa, tokens e a
classe da falha (`empty`, `non_json`, `schema`, `timeout`, `transport`). Nome, e-mail e o recrutador
nunca viram atributo. Sem endpoint, nada é enviado e a avaliação funciona igual.

O chat também deixa traces curtos, sem o texto da mensagem nem da resposta (a mensagem do
recrutador não passa pelo anonimizador):

```text
rotear_intencao        copilot.intent, copilot.intent_source (pattern | llm | fallback | reply)
└─ llm_call            só quando o classificador é chamado (copilot.role = intent_classifier)
pergunta_livre         copilot.chat_scope (application | job), copilot.outcome
└─ llm_call            copilot.role = chat_application | chat_job_queue
```

```bash
docker compose --profile observability up -d phoenix   # UI: http://127.0.0.1:6006 (projeto selection-copilot)
```

| Variável | Papel |
| --- | --- |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Base OTLP/HTTP (`/v1/traces` é acrescentado). Compose: `http://phoenix:6006`. Vazio → telemetria desligada. |
| `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` | URL completa de traces; tem precedência sobre a base. |
| `OTEL_EXPORTER_OTLP_HEADERS` | Cabeçalhos `k=v,k2=v2` (valores URL-encoded), para destinos com autenticação. |
| `OTEL_SERVICE_NAME` | Nome do serviço e do projeto no Phoenix (padrão `selection-copilot`). |
| `OTEL_SDK_DISABLED` | `true` desliga mesmo com endpoint. |
| `COPILOT_TRACE_CONTENT` | `true` envia prompt e resposta, somente do texto redigido; o ramo `original` nunca envia. Padrão: desligado. |

**Desligar:** comente `OTEL_EXPORTER_OTLP_ENDPOINT` no `docker-compose.yml` do pacote (ou use
`OTEL_SDK_DISABLED=true`). Com o endpoint configurado e o Phoenix parado, o serviço registra um único
aviso `telemetry: trace export failed` e segue; os spans daquele período se perdem.

**Trocar de destino** (só configuração, histórico não migra):

| Destino | Variáveis |
| --- | --- |
| Langfuse | `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT=<host>/api/public/otel/v1/traces`; `OTEL_EXPORTER_OTLP_HEADERS=Authorization=Basic%20<base64(pk:sk)>` |
| LangSmith | `OTEL_EXPORTER_OTLP_ENDPOINT=https://api.smith.langchain.com/otel`; `OTEL_EXPORTER_OTLP_HEADERS=x-api-key=<chave>,Langsmith-Project=<projeto>` |

**Retenção:** o Phoenix guarda os traces em SQLite no volume `phoenix_data`, sem expiração
(`PHOENIX_DEFAULT_RETENTION_POLICY_DAYS=0`; mude para N dias se quiser limpeza automática). Para
apagar tudo: `docker compose --profile observability down phoenix` e `docker volume rm` do volume
`*_phoenix_data`.

**Experimento:** `experiment:bias` grava sempre `spans.jsonl` na pasta de saída (e envia ao destino
OTLP quando configurado) e, ao final, `roles.csv` (execução × nó: latência, tentativas, tentativas
inválidas, tokens) e `roles-summary.csv` (modo × nó). Esses arquivos não dependem da ferramenta de
traces; para refazê-los:

```bash
npm run telemetry:export -- experiment-runs/<nome>
```

Uma execução retomada com `--retry-failed` acrescenta novos traces; os anteriores continuam no arquivo
(o custo deles foi real).
