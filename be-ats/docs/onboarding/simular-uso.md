# Simular uso do BE ATS (como Recruiter)

Plano para aprender o contrato HTTP e validar cobertura do fluxo de
recrutamento **só pelo backend**. Candidates não fazem login neste sistema: o
“usuário” autenticado é um **Recruiter** (Actor). Glossário:
[GLOSSARY.md](../../GLOSSARY.md). Subir a API:
[executar.md](executar.md).

## O que este plano cobre

| Trilha | Objetivo |
| --- | --- |
| **História operacional** | Após o seed (só para ter tokens), Ada cria um Job draft **só com título**, preenche as Job Sections, configura Hiring Process + Evaluation Rubric, abre só quando completo; Morgan Candidate candidata-se; Ben avalia e participa da entrevista; Ada contrata. |
| **Edge-cases** | Sondas curtas contra o estado do seed (draft/open/closed, incompleteness, status terminais, freeze, automation, etc.). |

Não reutilize o Job “Synthetic Open Role” como protagonista da história operacional — ele
existe para os edge-cases.

## Pré-condições

1. API em `http://127.0.0.1:3000` (Compose ou task **start backend**).
2. Banco limpo e semeado **nesta ordem** (uma corrida por reset):

```sh
# Host (Compose tools)
docker compose --profile tools run --rm reset
docker compose --profile tools run --rm migrate
docker compose --profile tools run --rm seed

# Ou, no Dev Container / Node local:
# npm run db:reset && npm run db:migrate && npm run db:seed
```

3. Health:

```sh
curl -sS http://127.0.0.1:3000/health/ready
```

4. Shell com `curl` e **Node 24** (já está no container `backend`). Os helpers
   abaixo usam Node para JSON/ETag — equivalente ao fluxo com `jq`, sem depender
   de pacote extra.

Tokens sintéticos do seed (inseguros por desenho):

| Actor | Token |
| --- | --- |
| Ada Recruiter | `seed-token-ada-recruiter` |
| Ben Recruiter | `seed-token-ben-recruiter` |
| Catalog Automation | `seed-token-catalog-automation` |
| Job Creation Copilot Automation | `seed-token-job-creation-copilot` |
| Dana Inactive | `seed-token-dana-inactive` |

IDs estáveis do seed (úteis na entrevista e em filtros de audit):

| Actor | id |
| --- | --- |
| Ada | `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` |
| Ben | `bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb` |
| Job Creation Copilot | `ffffffff-ffff-4fff-8fff-ffffffffffff` |

OpenAPI REST ao vivo: `GET http://127.0.0.1:3000/openapi.json`.
MCP do copiloto: **`POST /mcp`** (JSON-RPC; GET sem sessão SSE → 405) — ver
[executar.md](executar.md#mcp-insomnia--curl). Dump: `npm run openapi:mcp`.

### Insomnia vs shell

Cada passo com body tem:

1. **Body (Insomnia)** — JSON puro para colar. Troque placeholders `<NOME>` pelos
   valores da corrida (ids, ETags vêm dos responses anteriores).
2. **Shell** — `curl` com heredoc (sem barras de escape).

Headers típicos no Insomnia:

| Header | Valor |
| --- | --- |
| `Authorization` | `Bearer seed-token-ada-recruiter` (ou Ben / Auto / Dana) |
| `Content-Type` | `application/json` |
| `Idempotency-Key` | chave única do passo (ex. `sim-create-job`) |
| `If-Match` | ETag completo **com aspas**, ex. `"job:…:1"` |

---

## Helpers (cole uma vez no shell)

```sh
export BASE_URL=http://127.0.0.1:3000
export ADA='seed-token-ada-recruiter'
export BEN='seed-token-ben-recruiter'
export AUTO='seed-token-catalog-automation'
export COPILOT='seed-token-job-creation-copilot'
export DANA='seed-token-dana-inactive'

export ADA_ID=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa
export BEN_ID=bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb

HDR=/tmp/ats-headers.txt
BODY=/tmp/ats-body.json

# Captura status + headers + body. Imprime o body no stdout.
ats_curl() {
  local method=$1 url=$2
  shift 2
  curl -sS -D "$HDR" -o "$BODY" -X "$method" "$url" "$@"
  local code
  code=$(awk 'NR==1 {print $2}' "$HDR")
  echo "HTTP ${code}" >&2
  cat "$BODY"
  echo >&2
}

# Lê campo do último body (caminho com pontos; índices numéricos ok).
# Ex.: json id   |   json hiringProcess.stages.0.id   |   json application.version
json() {
  node -e '
    const fs = require("fs");
    const j = JSON.parse(fs.readFileSync("/tmp/ats-body.json", "utf8"));
    const path = process.argv[1].split(".");
    let v = j;
    for (const k of path) {
      v = /^\d+$/.test(k) ? v?.[Number(k)] : v?.[k];
    }
    if (v === undefined || v === null) {
      process.stderr.write("missing " + process.argv[1] + "\n");
      process.exit(1);
    }
    process.stdout.write(typeof v === "object" ? JSON.stringify(v) : String(v));
  ' "$1"
}

# ETag do último response (com aspas, como o If-Match exige).
etag() {
  node -e '
    const t = require("fs").readFileSync("/tmp/ats-headers.txt", "utf8");
    const m = /^etag:\s*(.+)\r?$/im.exec(t);
    if (!m) { process.stderr.write("no ETag\n"); process.exit(1); }
    process.stdout.write(m[1].trim());
  '
}

# Código de problem+json (quando a sonda deve falhar).
problem_code() {
  json code
}
```

Mutações autenticadas precisam de `Authorization: Bearer …` e
`Idempotency-Key`. Mutações de Job/Candidate/Application também exigem
`If-Match` com o ETag atual (`"job:<id>:<version>"` ou
`"application:<id>:<version>"`).

---

# História operacional (happy path)

Narrativa: Ada cria o Job **Platform Engineer (simulação)** como draft
mínimo, preenche as Job Sections até a completeness permitir `open`,
reconfigura Hiring Process + Evaluation Rubric, abre o Job; Morgan Candidate
candidata-se; Ben avalia; Ada registra entrevista e contrata.

## 1.1 Ada cria o Job (draft, só título)

`POST /v1/jobs` · Bearer Ada · `Idempotency-Key: sim-create-job`

**Body (Insomnia)**

```json
{
  "title": "Platform Engineer (simulação)"
}
```

**Shell**

```sh
ats_curl POST "$BASE_URL/v1/jobs" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: sim-create-job" \
  -d "$(cat <<EOF
{
  "title": "Platform Engineer (simulação)"
}
EOF
)"

export JOB_ID=$(json id)
export JOB_ETAG=$(etag)
export STAGE_SCREENING=$(json hiringProcess.stages.0.id)
export STAGE_INTERVIEW=$(json hiringProcess.stages.1.id)
export STAGE_OFFER=$(json hiringProcess.stages.2.id)
echo "JOB_ID=$JOB_ID"
echo "JOB_ETAG=$JOB_ETAG"
json jobSections
```

**Esperado:** `201`. Status `draft`. `description` e demais campos de seção
começam vazios/`null`. Hiring Process padrão: Screening → Interview → Offer
(seção `hiring_process` já `complete`). Rubrica ainda vazia. `jobSections`
mostra as outras seções `incomplete` com `missingFields`.

## 1.2 Ada tenta abrir cedo (incompleto) e preenche as Job Sections

Abrir agora deve falhar: o draft ainda não tem os campos mandatórios.

`POST /v1/jobs/<JOB_ID>/open` · Bearer Ada · `Idempotency-Key: sim-open-incomplete` · `If-Match: <JOB_ETAG>`

**Body (Insomnia)**

```json
{}
```

**Shell**

```sh
ats_curl POST "$BASE_URL/v1/jobs/$JOB_ID/open" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: sim-open-incomplete" \
  -H "If-Match: $JOB_ETAG" \
  -d '{}'
problem_code
```

**Esperado:** `409`, `code` = `job_incomplete`. O ETag do Job **não** muda.

Em seguida Ada preenche as seções mutáveis (ordem livre). Cada `PUT` exige
`If-Match` e incrementa a versão.

### Basics

`PUT /v1/jobs/<JOB_ID>/basics` · Bearer Ada · `Idempotency-Key: sim-basics` · `If-Match: <JOB_ETAG>`

**Body (Insomnia)**

```json
{
  "title": "Platform Engineer (simulação)",
  "department": "Engineering",
  "employmentType": "full_time",
  "seniority": "mid",
  "headcount": 1
}
```

**Shell**

```sh
ats_curl PUT "$BASE_URL/v1/jobs/$JOB_ID/basics" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: sim-basics" \
  -H "If-Match: $JOB_ETAG" \
  -d "$(cat <<EOF
{
  "title": "Platform Engineer (simulação)",
  "department": "Engineering",
  "employmentType": "full_time",
  "seniority": "mid",
  "headcount": 1
}
EOF
)"
export JOB_ETAG=$(etag)
json jobSections.basics
```

### Role details

`PUT /v1/jobs/<JOB_ID>/role-details` · Bearer Ada · `Idempotency-Key: sim-role-details` · `If-Match: <JOB_ETAG>`

**Body (Insomnia)**

```json
{
  "description": "Vaga sintética para exercitar o contrato HTTP do BE ATS.",
  "responsibilities": "Operar a API, documentar o contrato e acompanhar o fluxo de recrutamento.",
  "requirements": "Familiaridade com HTTP, JSON e shells.",
  "niceToHaves": "Experiência prévia com ATS."
}
```

**Shell**

```sh
ats_curl PUT "$BASE_URL/v1/jobs/$JOB_ID/role-details" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: sim-role-details" \
  -H "If-Match: $JOB_ETAG" \
  -d "$(cat <<EOF
{
  "description": "Vaga sintética para exercitar o contrato HTTP do BE ATS.",
  "responsibilities": "Operar a API, documentar o contrato e acompanhar o fluxo de recrutamento.",
  "requirements": "Familiaridade com HTTP, JSON e shells.",
  "niceToHaves": "Experiência prévia com ATS."
}
EOF
)"
export JOB_ETAG=$(etag)
```

### Location & work mode

`PUT /v1/jobs/<JOB_ID>/location-work-mode` · Bearer Ada · `Idempotency-Key: sim-location` · `If-Match: <JOB_ETAG>`

**Body (Insomnia)**

```json
{
  "workMode": "remote",
  "timezone": "America/Sao_Paulo"
}
```

**Shell**

```sh
ats_curl PUT "$BASE_URL/v1/jobs/$JOB_ID/location-work-mode" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: sim-location" \
  -H "If-Match: $JOB_ETAG" \
  -d "$(cat <<EOF
{
  "workMode": "remote",
  "timezone": "America/Sao_Paulo"
}
EOF
)"
export JOB_ETAG=$(etag)
```

### Compensation

`PUT /v1/jobs/<JOB_ID>/compensation` · Bearer Ada · `Idempotency-Key: sim-compensation` · `If-Match: <JOB_ETAG>`

**Body (Insomnia)**

```json
{
  "currency": "BRL",
  "salaryMin": 12000,
  "salaryMax": 18000,
  "payPeriod": "monthly",
  "benefitsSummary": "VR e plano de saúde."
}
```

**Shell**

```sh
ats_curl PUT "$BASE_URL/v1/jobs/$JOB_ID/compensation" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: sim-compensation" \
  -H "If-Match: $JOB_ETAG" \
  -d "$(cat <<EOF
{
  "currency": "BRL",
  "salaryMin": 12000,
  "salaryMax": 18000,
  "payPeriod": "monthly",
  "benefitsSummary": "VR e plano de saúde."
}
EOF
)"
export JOB_ETAG=$(etag)
```

### Requisition

`PUT /v1/jobs/<JOB_ID>/requisition` · Bearer Ada · `Idempotency-Key: sim-requisition` · `If-Match: <JOB_ETAG>`

**Body (Insomnia)**

```json
{
  "businessJustification": "Demanda sintética de onboarding do BE ATS.",
  "targetHireDate": "2099-01-01",
  "costCenter": "ENG-SIM"
}
```

**Shell**

```sh
ats_curl PUT "$BASE_URL/v1/jobs/$JOB_ID/requisition" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: sim-requisition" \
  -H "If-Match: $JOB_ETAG" \
  -d "$(cat <<EOF
{
  "businessJustification": "Demanda sintética de onboarding do BE ATS.",
  "targetHireDate": "2099-01-01",
  "costCenter": "ENG-SIM"
}
EOF
)"
export JOB_ETAG=$(etag)
```

### Hiring team

`PUT /v1/jobs/<JOB_ID>/hiring-team` · Bearer Ada · `Idempotency-Key: sim-hiring-team` · `If-Match: <JOB_ETAG>`

**Body (Insomnia)**

```json
{
  "hiringManagerName": "Ada Recruiter",
  "backupRecruiterNote": "Ben cobre quando Ada estiver ausente."
}
```

**Shell**

```sh
ats_curl PUT "$BASE_URL/v1/jobs/$JOB_ID/hiring-team" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: sim-hiring-team" \
  -H "If-Match: $JOB_ETAG" \
  -d "$(cat <<EOF
{
  "hiringManagerName": "Ada Recruiter",
  "backupRecruiterNote": "Ben cobre quando Ada estiver ausente."
}
EOF
)"
export JOB_ETAG=$(etag)
```

### Candidate form (Screening Questions)

`PUT /v1/jobs/<JOB_ID>/candidate-form` · Bearer Ada · `Idempotency-Key: sim-candidate-form` · `If-Match: <JOB_ETAG>`

**Body (Insomnia)**

```json
{
  "screeningQuestions": [
    {
      "prompt": "Você pode trabalhar remotamente no fuso America/Sao_Paulo?"
    }
  ]
}
```

**Shell**

```sh
ats_curl PUT "$BASE_URL/v1/jobs/$JOB_ID/candidate-form" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: sim-candidate-form" \
  -H "If-Match: $JOB_ETAG" \
  -d "$(cat <<EOF
{
  "screeningQuestions": [
    {
      "prompt": "Você pode trabalhar remotamente no fuso America/Sao_Paulo?"
    }
  ]
}
EOF
)"
export JOB_ETAG=$(etag)
json jobSections
```

**Esperado:** `200` em cada seção. Após o Candidate form, as seções 1–7 devem
estar `complete`. Ainda falta Evaluation Rubric (`criteria`) para abrir — e
nesta história Ada ainda reconfigura o Hiring Process.

## 1.3 Ada reconfigura o Hiring Process (antes da 1ª Application)

Inclui um Stage **Take-home** entre Screening e Interview, preservando os ids
existentes. O `PUT` **substitui a lista inteira** de Stages.

`PUT /v1/jobs/<JOB_ID>/hiring-process` · Bearer Ada · `Idempotency-Key: sim-hiring-process` · `If-Match: <JOB_ETAG>`

**Body (Insomnia)**

```json
{
  "stages": [
    { "id": "<STAGE_SCREENING>", "name": "Screening" },
    { "name": "Take-home" },
    { "id": "<STAGE_INTERVIEW>", "name": "Interview" },
    { "id": "<STAGE_OFFER>", "name": "Offer" }
  ]
}
```

**Shell**

```sh
ats_curl PUT "$BASE_URL/v1/jobs/$JOB_ID/hiring-process" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: sim-hiring-process" \
  -H "If-Match: $JOB_ETAG" \
  -d "$(cat <<EOF
{
  "stages": [
    { "id": "$STAGE_SCREENING", "name": "Screening" },
    { "name": "Take-home" },
    { "id": "$STAGE_INTERVIEW", "name": "Interview" },
    { "id": "$STAGE_OFFER", "name": "Offer" }
  ]
}
EOF
)"

export JOB_ETAG=$(etag)
export STAGE_SCREENING=$(json hiringProcess.stages.0.id)
export STAGE_TAKEHOME=$(json hiringProcess.stages.1.id)
export STAGE_INTERVIEW=$(json hiringProcess.stages.2.id)
export STAGE_OFFER=$(json hiringProcess.stages.3.id)
```

**Esperado:** `200`. Quatro Stages na ordem acima. Versão do Job incrementa;
atualize sempre `JOB_ETAG`.

## 1.4 Ada define a Evaluation Rubric

A 1ª Application exige **pelo menos um Criterion em cada Stage** (senão
`incomplete_rubric`). Nesta história só avaliamos Screening e Interview; os
outros Criteria existem para satisfazer o freeze. Para **abrir** o Job basta
≥1 Criterion no total; aqui preenchemos todos os Stages.

`PUT /v1/jobs/<JOB_ID>/evaluation-rubric` · Bearer Ada · `Idempotency-Key: sim-rubric` · `If-Match: <JOB_ETAG>`

**Body (Insomnia)**

```json
{
  "stages": [
    {
      "stageId": "<STAGE_SCREENING>",
      "criteria": [
        {
          "name": "Fundamentos",
          "description": "Domínio básico do problema e comunicação escrita."
        }
      ]
    },
    {
      "stageId": "<STAGE_TAKEHOME>",
      "criteria": [
        {
          "name": "Qualidade do exercício",
          "description": "Clareza e correção do Take-home."
        }
      ]
    },
    {
      "stageId": "<STAGE_INTERVIEW>",
      "criteria": [
        {
          "name": "Profundidade técnica",
          "description": "Explica trade-offs com clareza."
        }
      ]
    },
    {
      "stageId": "<STAGE_OFFER>",
      "criteria": [
        {
          "name": "Prontidão para oferta",
          "description": "Alinhamento de expectativa e disponibilidade."
        }
      ]
    }
  ]
}
```

**Shell**

```sh
ats_curl PUT "$BASE_URL/v1/jobs/$JOB_ID/evaluation-rubric" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: sim-rubric" \
  -H "If-Match: $JOB_ETAG" \
  -d "$(cat <<EOF
{
  "stages": [
    {
      "stageId": "$STAGE_SCREENING",
      "criteria": [
        {
          "name": "Fundamentos",
          "description": "Domínio básico do problema e comunicação escrita."
        }
      ]
    },
    {
      "stageId": "$STAGE_TAKEHOME",
      "criteria": [
        {
          "name": "Qualidade do exercício",
          "description": "Clareza e correção do Take-home."
        }
      ]
    },
    {
      "stageId": "$STAGE_INTERVIEW",
      "criteria": [
        {
          "name": "Profundidade técnica",
          "description": "Explica trade-offs com clareza."
        }
      ]
    },
    {
      "stageId": "$STAGE_OFFER",
      "criteria": [
        {
          "name": "Prontidão para oferta",
          "description": "Alinhamento de expectativa e disponibilidade."
        }
      ]
    }
  ]
}
EOF
)"

export JOB_ETAG=$(etag)
export CRITERION_SCREENING=$(json evaluationRubric.stages.0.criteria.0.id)
export CRITERION_INTERVIEW=$(json evaluationRubric.stages.2.criteria.0.id)
json jobSections.evaluation_rubric
```

**Esperado:** `200`. Guarde os `criterionId` usados nas Evaluations — cada
Evaluation exige resposta a **todos** os Criteria do Stage atual.
`jobSections.evaluation_rubric.status` = `complete`.

## 1.5 Ada abre o Job

Com todas as Job Sections completas, `open` deve suceder.

`POST /v1/jobs/<JOB_ID>/open` · Bearer Ada · `Idempotency-Key: sim-open-job` · `If-Match: <JOB_ETAG>`

**Body (Insomnia)**

```json
{}
```

**Shell**

```sh
ats_curl POST "$BASE_URL/v1/jobs/$JOB_ID/open" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: sim-open-job" \
  -H "If-Match: $JOB_ETAG" \
  -d '{}'

export JOB_ETAG=$(etag)
json status
json jobSections
```

**Esperado:** `200`, `status` = `open`. Completeness permanece no read model.
Só Job open recebe Application nova.

## 1.6 Ada cria o Candidate

`POST /v1/candidates` · Bearer Ada · `Idempotency-Key: sim-create-candidate`

**Body (Insomnia)**

```json
{
  "name": "Morgan Candidate",
  "email": "morgan.candidate@example.invalid"
}
```

**Shell**

```sh
ats_curl POST "$BASE_URL/v1/candidates" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: sim-create-candidate" \
  -d "$(cat <<EOF
{
  "name": "Morgan Candidate",
  "email": "morgan.candidate@example.invalid"
}
EOF
)"

export CANDIDATE_ID=$(json id)
```

**Esperado:** `201`. Email normalizado e único na organização.

## 1.7 Ada cria a Application (congela o processo)

A criação captura o **Resume Snapshot** imutável e coloca a Application
`active` no primeiro Stage (Screening). Isso **não** é Stage Transition. A
estrutura do Hiring Process / rubrica congela daqui em diante.

`POST /v1/applications` · Bearer Ada · `Idempotency-Key: sim-create-application`

**Body (Insomnia)**

```json
{
  "candidateId": "<CANDIDATE_ID>",
  "jobId": "<JOB_ID>",
  "resumeSnapshot": "Resume sintético de Morgan: experiência com APIs e Postgres."
}
```

**Shell**

```sh
ats_curl POST "$BASE_URL/v1/applications" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: sim-create-application" \
  -d "$(cat <<EOF
{
  "candidateId": "$CANDIDATE_ID",
  "jobId": "$JOB_ID",
  "resumeSnapshot": "Resume sintético de Morgan: experiência com APIs e Postgres."
}
EOF
)"

export APPLICATION_ID=$(json id)
export APP_ETAG=$(etag)
json status
json currentStageId
```

**Esperado:** `201`, `status` = `active`, `currentStageId` = Screening.

## 1.8 Ada adiciona uma Application Note

`POST /v1/applications/<APPLICATION_ID>/notes` · Bearer Ada · `Idempotency-Key: sim-note-screening` · `If-Match: <APP_ETAG>`

**Body (Insomnia)**

```json
{
  "stageId": "<STAGE_SCREENING>",
  "text": "Currículo alinhado; seguir para avaliação de Screening."
}
```

**Shell**

```sh
ats_curl POST "$BASE_URL/v1/applications/$APPLICATION_ID/notes" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: sim-note-screening" \
  -H "If-Match: $APP_ETAG" \
  -d "$(cat <<EOF
{
  "stageId": "$STAGE_SCREENING",
  "text": "Currículo alinhado; seguir para avaliação de Screening."
}
EOF
)"

export APP_ETAG=$(etag)
```

**Esperado:** `201`. Note não altera status nem Stage; ainda assim bumpa a
versão da Application (novo ETag).

## 1.9 Ben avalia no Screening

Evaluation é atribuída ao Actor autenticado (Ben). Recommendation não muda o
Application Status sozinha.

`POST /v1/applications/<APPLICATION_ID>/evaluations` · Bearer Ben · `Idempotency-Key: sim-eval-screening` · `If-Match: <APP_ETAG>`

**Body (Insomnia)**

```json
{
  "recommendation": "yes",
  "responses": [
    {
      "criterionId": "<CRITERION_SCREENING>",
      "score": 4,
      "evidence": "Boa leitura do problema; exemplos concretos."
    }
  ]
}
```

**Shell**

```sh
ats_curl POST "$BASE_URL/v1/applications/$APPLICATION_ID/evaluations" \
  -H "Authorization: Bearer $BEN" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: sim-eval-screening" \
  -H "If-Match: $APP_ETAG" \
  -d "$(cat <<EOF
{
  "recommendation": "yes",
  "responses": [
    {
      "criterionId": "$CRITERION_SCREENING",
      "score": 4,
      "evidence": "Boa leitura do problema; exemplos concretos."
    }
  ]
}
EOF
)"

export APP_ETAG=$(etag)
export EVAL_SCREENING_ID=$(json id)
json actorId
json recommendation
```

**Esperado:** `201`, `actorId` = Ben, Recommendation `yes`.

## 1.10 Ada move Screening → Take-home

`POST /v1/applications/<APPLICATION_ID>/move` · Bearer Ada · `Idempotency-Key: sim-move-takehome` · `If-Match: <APP_ETAG>`

**Body (Insomnia)**

```json
{
  "stageId": "<STAGE_TAKEHOME>",
  "justification": "Screening ok; enviar exercício Take-home.",
  "citedEvaluationIds": ["<EVAL_SCREENING_ID>"]
}
```

**Shell**

```sh
ats_curl POST "$BASE_URL/v1/applications/$APPLICATION_ID/move" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: sim-move-takehome" \
  -H "If-Match: $APP_ETAG" \
  -d "$(cat <<EOF
{
  "stageId": "$STAGE_TAKEHOME",
  "justification": "Screening ok; enviar exercício Take-home.",
  "citedEvaluationIds": ["$EVAL_SCREENING_ID"]
}
EOF
)"

export APP_ETAG=$(etag)
json application.currentStageId
json decision.kind
```

**Esperado:** `200`. Resposta traz `application`, `stageTransition` e
`decision` (`stage_move`). `currentStageId` = Take-home.

## 1.11 Ada move Take-home → Interview

`POST /v1/applications/<APPLICATION_ID>/move` · Bearer Ada · `Idempotency-Key: sim-move-interview` · `If-Match: <APP_ETAG>`

**Body (Insomnia)**

```json
{
  "stageId": "<STAGE_INTERVIEW>",
  "justification": "Take-home entregue; agendar entrevista."
}
```

**Shell**

```sh
ats_curl POST "$BASE_URL/v1/applications/$APPLICATION_ID/move" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: sim-move-interview" \
  -H "If-Match: $APP_ETAG" \
  -d "$(cat <<EOF
{
  "stageId": "$STAGE_INTERVIEW",
  "justification": "Take-home entregue; agendar entrevista."
}
EOF
)"

export APP_ETAG=$(etag)
```

## 1.12 Ada registra Interview Record (com Ben)

`POST /v1/applications/<APPLICATION_ID>/interviews` · Bearer Ada · `Idempotency-Key: sim-interview` · `If-Match: <APP_ETAG>`

**Body (Insomnia)**

```json
{
  "stageId": "<STAGE_INTERVIEW>",
  "summary": "Entrevista sintética: desenho de API e trade-offs de consistência.",
  "occurredAt": "2026-07-15T15:00:00.000Z",
  "participants": [
    {
      "name": "Morgan Candidate",
      "role": "candidate"
    },
    {
      "name": "Ada Recruiter (synthetic)",
      "role": "interviewer",
      "actorId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
    },
    {
      "name": "Ben Recruiter (synthetic)",
      "role": "interviewer",
      "actorId": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
    }
  ]
}
```

**Shell**

```sh
ats_curl POST "$BASE_URL/v1/applications/$APPLICATION_ID/interviews" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: sim-interview" \
  -H "If-Match: $APP_ETAG" \
  -d "$(cat <<EOF
{
  "stageId": "$STAGE_INTERVIEW",
  "summary": "Entrevista sintética: desenho de API e trade-offs de consistência.",
  "occurredAt": "2026-07-15T15:00:00.000Z",
  "participants": [
    {
      "name": "Morgan Candidate",
      "role": "candidate"
    },
    {
      "name": "Ada Recruiter (synthetic)",
      "role": "interviewer",
      "actorId": "$ADA_ID"
    },
    {
      "name": "Ben Recruiter (synthetic)",
      "role": "interviewer",
      "actorId": "$BEN_ID"
    }
  ]
}
EOF
)"

export APP_ETAG=$(etag)
```

**Esperado:** `201`. Participant Snapshot preserva nome/papel mesmo se o Actor
mudar depois.

## 1.13 Ben avalia no Interview

`POST /v1/applications/<APPLICATION_ID>/evaluations` · Bearer Ben · `Idempotency-Key: sim-eval-interview` · `If-Match: <APP_ETAG>`

**Body (Insomnia)**

```json
{
  "recommendation": "strong_yes",
  "responses": [
    {
      "criterionId": "<CRITERION_INTERVIEW>",
      "score": 5,
      "evidence": "Explicou trade-offs com exemplos do exercício."
    }
  ]
}
```

**Shell**

```sh
ats_curl POST "$BASE_URL/v1/applications/$APPLICATION_ID/evaluations" \
  -H "Authorization: Bearer $BEN" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: sim-eval-interview" \
  -H "If-Match: $APP_ETAG" \
  -d "$(cat <<EOF
{
  "recommendation": "strong_yes",
  "responses": [
    {
      "criterionId": "$CRITERION_INTERVIEW",
      "score": 5,
      "evidence": "Explicou trade-offs com exemplos do exercício."
    }
  ]
}
EOF
)"

export APP_ETAG=$(etag)
export EVAL_INTERVIEW_ID=$(json id)
```

## 1.14 Ada move Interview → Offer

`POST /v1/applications/<APPLICATION_ID>/move` · Bearer Ada · `Idempotency-Key: sim-move-offer` · `If-Match: <APP_ETAG>`

**Body (Insomnia)**

```json
{
  "stageId": "<STAGE_OFFER>",
  "justification": "Entrevista forte; preparar oferta.",
  "citedEvaluationIds": ["<EVAL_INTERVIEW_ID>"]
}
```

**Shell**

```sh
ats_curl POST "$BASE_URL/v1/applications/$APPLICATION_ID/move" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: sim-move-offer" \
  -H "If-Match: $APP_ETAG" \
  -d "$(cat <<EOF
{
  "stageId": "$STAGE_OFFER",
  "justification": "Entrevista forte; preparar oferta.",
  "citedEvaluationIds": ["$EVAL_INTERVIEW_ID"]
}
EOF
)"

export APP_ETAG=$(etag)
```

## 1.15 Ada contrata (hire)

Application Status passa a `hired` (terminal). Stage atual permanece Offer —
Status ≠ Stage.

`POST /v1/applications/<APPLICATION_ID>/hire` · Bearer Ada · `Idempotency-Key: sim-hire` · `If-Match: <APP_ETAG>`

**Body (Insomnia)**

```json
{
  "justification": "Aprovado no processo Platform Engineer (simulação).",
  "citedEvaluationIds": ["<EVAL_INTERVIEW_ID>"]
}
```

**Shell**

```sh
ats_curl POST "$BASE_URL/v1/applications/$APPLICATION_ID/hire" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: sim-hire" \
  -H "If-Match: $APP_ETAG" \
  -d "$(cat <<EOF
{
  "justification": "Aprovado no processo Platform Engineer (simulação).",
  "citedEvaluationIds": ["$EVAL_INTERVIEW_ID"]
}
EOF
)"

export APP_ETAG=$(etag)
json application.status
json decision.kind
```

**Esperado:** `200`, `application.status` = `hired`, `decision.kind` = `hire`.

## 1.16 Conferência de leitura

`GET /v1/applications/<APPLICATION_ID>` · Bearer Ada · sem body

**Shell**

```sh
ats_curl GET "$BASE_URL/v1/applications/$APPLICATION_ID" \
  -H "Authorization: Bearer $ADA"

json status
json currentStageId
node -e '
  const j = JSON.parse(require("fs").readFileSync("/tmp/ats-body.json","utf8"));
  console.log({
    transitions: j.stageTransitions?.length,
    decisions: j.decisions?.length,
    evaluations: j.evaluations?.length,
    interviews: j.interviews?.length,
    notes: j.notes?.length,
  });
'
```

**Esperado:** detalhe com transitions, decisions, evaluations, interview e note.

História operacional concluída se Morgan está `hired` no seu Job, com processo customizado e
autoria mista Ada/Ben.

---

# Edge-cases (sondas no seed)

Cada sonda: intenção → um ou poucos requests → resultado esperado (`code` em
problem+json quando falha). Liste Jobs/Applications por status e faça GET para
descobrir títulos/ids do seed (listagens devolvem só `{ id }`).

## 2.0 Localizar recursos do seed

```sh
find_job_by_title() {
  local status=$1 title=$2
  local ids
  ids=$(curl -sS "$BASE_URL/v1/jobs?status=$status&limit=100" \
    -H "Authorization: Bearer $ADA" \
    | node -e 'let d="";process.stdin.on("data",c=>d+=c);process.stdin.on("end",()=>{JSON.parse(d).data.forEach(x=>console.log(x.id))})')
  for id in $ids; do
    local t
    t=$(curl -sS "$BASE_URL/v1/jobs/$id" -H "Authorization: Bearer $ADA" \
      | node -e 'let d="";process.stdin.on("data",c=>d+=c);process.stdin.on("end",()=>console.log(JSON.parse(d).title))')
    if [ "$t" = "$title" ]; then
      echo "$id"
      return 0
    fi
  done
  return 1
}

export DRAFT_JOB_ID=$(find_job_by_title draft "Synthetic Draft Role")
export OPEN_JOB_ID=$(find_job_by_title open "Synthetic Open Role")
export CLOSED_JOB_ID=$(find_job_by_title closed "Synthetic Closed Role")

find_app() {
  local status=$1
  curl -sS "$BASE_URL/v1/applications?jobId=$OPEN_JOB_ID&status=$status&limit=100" \
    -H "Authorization: Bearer $ADA" \
    | node -e 'let d="";process.stdin.on("data",c=>d+=c);process.stdin.on("end",()=>{const a=JSON.parse(d).data[0]; if(!a) process.exit(1); console.log(a.id)})'
}

export SEED_ACTIVE_APP=$(find_app active)
export SEED_HIRED_APP=$(find_app hired)
export SEED_REJECTED_APP=$(find_app rejected)
export SEED_WITHDRAWN_APP=$(find_app withdrawn)
```

Títulos esperados: `Synthetic Draft Role` | `Synthetic Open Role` |
`Synthetic Closed Role`.

## 2.1 Draft não recebe Application

Primeiro: `GET /v1/candidates?q=Casey&limit=10` → guarde `<CASEY_ID>`.

`POST /v1/applications` · Bearer Ada · `Idempotency-Key: probe-app-on-draft`

**Body (Insomnia)**

```json
{
  "candidateId": "<CASEY_ID>",
  "jobId": "<DRAFT_JOB_ID>",
  "resumeSnapshot": "Tentativa inválida em Job draft."
}
```

**Shell**

```sh
ats_curl GET "$BASE_URL/v1/candidates?q=Casey&limit=10" -H "Authorization: Bearer $ADA"
export CASEY_ID=$(json data.0.id)

ats_curl POST "$BASE_URL/v1/applications" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: probe-app-on-draft" \
  -d "$(cat <<EOF
{
  "candidateId": "$CASEY_ID",
  "jobId": "$DRAFT_JOB_ID",
  "resumeSnapshot": "Tentativa inválida em Job draft."
}
EOF
)"
problem_code
```

**Esperado:** `409`, `code` = `job_not_open`.

## 2.2 Draft incompleto não abre

O Job draft do seed só tem título — abrir deve falhar por incompleteness.

`POST /v1/jobs/<DRAFT_JOB_ID>/open` · Bearer Ada · `Idempotency-Key: probe-open-incomplete` · `If-Match: <DRAFT_JOB_ETAG>`

**Body (Insomnia)**

```json
{}
```

**Shell**

```sh
ats_curl GET "$BASE_URL/v1/jobs/$DRAFT_JOB_ID" -H "Authorization: Bearer $ADA"
export DRAFT_JOB_ETAG=$(etag)
json jobSections.basics

ats_curl POST "$BASE_URL/v1/jobs/$DRAFT_JOB_ID/open" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: probe-open-incomplete" \
  -H "If-Match: $DRAFT_JOB_ETAG" \
  -d '{}'
problem_code
```

**Esperado:** `409`, `code` = `job_incomplete`. `jobSections` no GET mostra
campos mandatórios faltando.

## 2.3 Closed não recebe Application nova

`POST /v1/applications` · Bearer Ada · `Idempotency-Key: probe-app-on-closed`

**Body (Insomnia)**

```json
{
  "candidateId": "<CASEY_ID>",
  "jobId": "<CLOSED_JOB_ID>",
  "resumeSnapshot": "Tentativa inválida em Job closed."
}
```

**Shell**

```sh
ats_curl POST "$BASE_URL/v1/applications" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: probe-app-on-closed" \
  -d "$(cat <<EOF
{
  "candidateId": "$CASEY_ID",
  "jobId": "$CLOSED_JOB_ID",
  "resumeSnapshot": "Tentativa inválida em Job closed."
}
EOF
)"
problem_code
```

**Esperado:** `409`, `code` = `job_not_open`.

## 2.4 Hiring Process congelado após 1ª Application

O Job open do seed já tem Applications — reconfigurar deve falhar.

`PUT /v1/jobs/<OPEN_JOB_ID>/hiring-process` · Bearer Ada · `Idempotency-Key: probe-frozen-process` · `If-Match: <OPEN_JOB_ETAG>`

**Body (Insomnia)**

```json
{
  "stages": [
    { "id": "<OPEN_SCREENING>", "name": "Should Not Rename" }
  ]
}
```

**Shell**

```sh
ats_curl GET "$BASE_URL/v1/jobs/$OPEN_JOB_ID" -H "Authorization: Bearer $ADA"
export OPEN_JOB_ETAG=$(etag)
export OPEN_SCREENING=$(json hiringProcess.stages.0.id)

ats_curl PUT "$BASE_URL/v1/jobs/$OPEN_JOB_ID/hiring-process" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: probe-frozen-process" \
  -H "If-Match: $OPEN_JOB_ETAG" \
  -d "$(cat <<EOF
{
  "stages": [
    { "id": "$OPEN_SCREENING", "name": "Should Not Rename" }
  ]
}
EOF
)"
problem_code
```

**Esperado:** `409`, `code` = `configuration_frozen`.

## 2.5 Move só se Application active

`POST /v1/applications/<SEED_HIRED_APP>/move` · Bearer Ada · `Idempotency-Key: probe-move-hired` · `If-Match: <HIRED_ETAG>`

**Body (Insomnia)**

```json
{
  "stageId": "<OTHER_STAGE>",
  "justification": "Não deveria mover Application hired."
}
```

**Shell**

```sh
ats_curl GET "$BASE_URL/v1/applications/$SEED_HIRED_APP" \
  -H "Authorization: Bearer $ADA"
export HIRED_ETAG=$(etag)
export HIRED_STAGE=$(json currentStageId)
export OTHER_STAGE=$(json job.hiringProcess.stages.0.id)
# se OTHER_STAGE == HIRED_STAGE, use stages.2.id

ats_curl POST "$BASE_URL/v1/applications/$SEED_HIRED_APP/move" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: probe-move-hired" \
  -H "If-Match: $HIRED_ETAG" \
  -d "$(cat <<EOF
{
  "stageId": "$OTHER_STAGE",
  "justification": "Não deveria mover Application hired."
}
EOF
)"
problem_code
```

**Esperado:** `409`, `code` = `application_not_active`.

## 2.6 Reopen de rejected

`POST /v1/applications/<SEED_REJECTED_APP>/reopen` · Bearer Ada · `Idempotency-Key: probe-reopen-rejected` · `If-Match: <REJECTED_ETAG>`

**Body (Insomnia)**

```json
{
  "justification": "Reabrir para nova consideração sintética."
}
```

**Shell**

```sh
ats_curl GET "$BASE_URL/v1/applications/$SEED_REJECTED_APP" \
  -H "Authorization: Bearer $ADA"
export REJECTED_ETAG=$(etag)

ats_curl POST "$BASE_URL/v1/applications/$SEED_REJECTED_APP/reopen" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: probe-reopen-rejected" \
  -H "If-Match: $REJECTED_ETAG" \
  -d "$(cat <<EOF
{
  "justification": "Reabrir para nova consideração sintética."
}
EOF
)"

json application.status
```

**Esperado:** `200`, `status` = `active` de novo. Stage atual não muda no
reopen.

## 2.7 Evaluation supersede (mesmo autor, mesmo Stage)

Use a Application active do seed (Casey, em Screening). Envie uma Evaluation,
depois outra com `supersedesEvaluationId`.

### 2.6a Primeira Evaluation

`POST /v1/applications/<SEED_ACTIVE_APP>/evaluations` · Bearer Ada · `Idempotency-Key: probe-eval-1` · `If-Match: <ACTIVE_ETAG>`

**Body (Insomnia)**

```json
{
  "recommendation": "yes",
  "responses": [
    {
      "criterionId": "<ACTIVE_CRITERION>",
      "score": 3,
      "evidence": "Primeira avaliação sintética."
    }
  ]
}
```

### 2.6b Supersede

`POST /v1/applications/<SEED_ACTIVE_APP>/evaluations` · Bearer Ada · `Idempotency-Key: probe-eval-2-supersede` · `If-Match: <ACTIVE_ETAG>`

**Body (Insomnia)**

```json
{
  "recommendation": "strong_yes",
  "supersedesEvaluationId": "<EVAL_1>",
  "responses": [
    {
      "criterionId": "<ACTIVE_CRITERION>",
      "score": 4,
      "evidence": "Correção sintética da avaliação."
    }
  ]
}
```

**Shell**

```sh
ats_curl GET "$BASE_URL/v1/applications/$SEED_ACTIVE_APP" \
  -H "Authorization: Bearer $ADA"
export ACTIVE_ETAG=$(etag)
export ACTIVE_CRITERION=$(node -e '
  const j=JSON.parse(require("fs").readFileSync("/tmp/ats-body.json","utf8"));
  const block=j.job.evaluationRubric.stages.find(s=>s.stageId===j.currentStageId);
  console.log(block.criteria[0].id);
')

ats_curl POST "$BASE_URL/v1/applications/$SEED_ACTIVE_APP/evaluations" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: probe-eval-1" \
  -H "If-Match: $ACTIVE_ETAG" \
  -d "$(cat <<EOF
{
  "recommendation": "yes",
  "responses": [
    {
      "criterionId": "$ACTIVE_CRITERION",
      "score": 3,
      "evidence": "Primeira avaliação sintética."
    }
  ]
}
EOF
)"
export ACTIVE_ETAG=$(etag)
export EVAL_1=$(json id)

ats_curl POST "$BASE_URL/v1/applications/$SEED_ACTIVE_APP/evaluations" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: probe-eval-2-supersede" \
  -H "If-Match: $ACTIVE_ETAG" \
  -d "$(cat <<EOF
{
  "recommendation": "strong_yes",
  "supersedesEvaluationId": "$EVAL_1",
  "responses": [
    {
      "criterionId": "$ACTIVE_CRITERION",
      "score": 4,
      "evidence": "Correção sintética da avaliação."
    }
  ]
}
EOF
)"
json supersedesEvaluationId
```

**Esperado:** segunda Evaluation com `supersedesEvaluationId` = id da primeira;
a primeira permanece no histórico.

## 2.8 Automation fora do permitido

Automation do seed só pode `createCandidate` / `listCandidates` / `getCandidate`.

`POST /v1/jobs` · Bearer Auto · `Idempotency-Key: probe-auto-create-job`

**Body (Insomnia)**

```json
{
  "title": "Should Fail"
}
```

**Shell**

```sh
ats_curl POST "$BASE_URL/v1/jobs" \
  -H "Authorization: Bearer $AUTO" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: probe-auto-create-job" \
  -d "$(cat <<EOF
{
  "title": "Should Fail"
}
EOF
)"
problem_code
```

**Esperado:** `403`, `code` = `operation_not_allowed`.

```sh
ats_curl GET "$BASE_URL/v1/candidates?limit=5" \
  -H "Authorization: Bearer $AUTO"
```

**Esperado:** `200` (leitura de Candidates permitida).

## 2.9 Recruiter inativo (Dana)

`GET /v1/jobs?limit=5` · Bearer Dana · sem body

```sh
ats_curl GET "$BASE_URL/v1/jobs?limit=5" \
  -H "Authorization: Bearer $DANA"
problem_code
```

**Esperado:** `401`, `code` = `unauthenticated` (Actor inativo não autentica).

## 2.10 Email de Candidate duplicado

`POST /v1/candidates` · Bearer Ada · `Idempotency-Key: probe-dup-email`

**Body (Insomnia)**

```json
{
  "name": "Casey Clone",
  "email": "casey.candidate@example.invalid"
}
```

**Shell**

```sh
ats_curl POST "$BASE_URL/v1/candidates" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: probe-dup-email" \
  -d "$(cat <<EOF
{
  "name": "Casey Clone",
  "email": "casey.candidate@example.invalid"
}
EOF
)"
problem_code
```

**Esperado:** `409`, `code` = `email_conflict`.

## 2.11 Application duplicada (mesmo Candidate + Job)

Casey já tem Application no Synthetic Open Role.

`POST /v1/applications` · Bearer Ada · `Idempotency-Key: probe-dup-application`

**Body (Insomnia)**

```json
{
  "candidateId": "<CASEY_ID>",
  "jobId": "<OPEN_JOB_ID>",
  "resumeSnapshot": "Segunda tentativa inválida."
}
```

**Shell**

```sh
ats_curl POST "$BASE_URL/v1/applications" \
  -H "Authorization: Bearer $ADA" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: probe-dup-application" \
  -d "$(cat <<EOF
{
  "candidateId": "$CASEY_ID",
  "jobId": "$OPEN_JOB_ID",
  "resumeSnapshot": "Segunda tentativa inválida."
}
EOF
)"
problem_code
```

**Esperado:** `409`, `code` = `application_conflict`.

## 2.12 Audit list

`GET /v1/audit-entries?actorId=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa&limit=20` · Bearer Ada · sem body

```sh
ats_curl GET "$BASE_URL/v1/audit-entries?actorId=$ADA_ID&limit=20" \
  -H "Authorization: Bearer $ADA"

node -e '
  const j = JSON.parse(require("fs").readFileSync("/tmp/ats-body.json","utf8"));
  console.log(j.data.slice(0,5).map(e => ({
    operationName: e.operationName,
    result: e.result,
    occurredAt: e.occurredAt,
  })));
'
```

**Esperado:** `200` com entradas correlacionáveis (sem payloads sensíveis
completos). Filtre também por `resourceId=<APPLICATION_ID>` da história operacional.

---

## Checklist rápido de cobertura

Marque ao concluir:

**História operacional**

- [ ] Job draft só com título → Job Sections → Stages → rubrica → open
- [ ] `job_incomplete` ao abrir cedo; open só com seções completas
- [ ] Candidate + Application com Resume Snapshot
- [ ] Note, Evaluation (Ben), Interview (Ada+Ben), moves com Decision
- [ ] hire (Status `hired`, Stage permanece)

**Edge-cases**

- [ ] `job_not_open` (draft e closed)
- [ ] `job_incomplete` no draft do seed
- [ ] `configuration_frozen`
- [ ] `application_not_active` no move
- [ ] reopen rejected → active
- [ ] Evaluation supersede
- [ ] Automation 403 vs list Candidates 200
- [ ] Dana inativa `unauthenticated`
- [ ] `email_conflict` / `application_conflict`
- [ ] audit-entries

## Repetir a simulação

Só com novo ciclo `reset` → `migrate` → `seed`. Idempotency-Keys e emails
deste documento são fixos de propósito.

## Ver também

- Gate automatizado da história operacional: `npm run demo` (Compose profile `demo`; ADR 0003)
- Edge-cases automatizados: `npm run demo:edge-cases` (contra o seed)
- Âncoras `1.x` no markdown: `npm run gate:simular-uso-anchors` (verify)
- [Como executar](executar.md)
- [Arquitetura](arquitetura.md)
- [GLOSSARY.md](../../GLOSSARY.md)
