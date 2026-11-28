/**
 * Automated drift gate for simular-uso.md história operacional (+ HTTP contract prologue).
 * See docs/adr/0003-demo-mirrors-simular-uso-part-1.md.
 */
import { randomUUID } from "node:crypto";

import { OPENAPI_EXAMPLES } from "../src/adapters/http/openapi-examples.js";
import {
  SEED_AUTOMATION,
  SEED_RECRUITER_ADA,
  SEED_RECRUITER_BEN,
} from "../src/demo/seed-constants.js";
import {
  SIMULAR_USO_PART1_STEP_ANCHORS,
  type SimularUsoPart1StepAnchor,
} from "../src/demo/simular-uso-part1-anchors.js";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const adaToken =
  process.env.DEMO_RECRUITER_TOKEN ?? SEED_RECRUITER_ADA.token;
const benToken =
  process.env.DEMO_BEN_TOKEN ?? SEED_RECRUITER_BEN.token;
const automationToken =
  process.env.DEMO_AUTOMATION_TOKEN ?? SEED_AUTOMATION.token;

const JOB_SECTION_UPDATES = [
  {
    path: "basics",
    payload: OPENAPI_EXAMPLES.updateJobBasicsRequest,
  },
  {
    path: "role-details",
    payload: OPENAPI_EXAMPLES.updateJobRoleDetailsRequest,
  },
  {
    path: "location-work-mode",
    payload: OPENAPI_EXAMPLES.updateJobLocationWorkModeRequest,
  },
  {
    path: "compensation",
    payload: OPENAPI_EXAMPLES.updateJobCompensationRequest,
  },
  {
    path: "requisition",
    payload: OPENAPI_EXAMPLES.updateJobRequisitionRequest,
  },
  {
    path: "hiring-team",
    payload: OPENAPI_EXAMPLES.updateJobHiringTeamRequest,
  },
  {
    path: "candidate-form",
    payload: OPENAPI_EXAMPLES.updateJobCandidateFormRequest,
  },
] as const;

interface ProblemBody {
  code?: string;
}

interface StageRef {
  id: string;
  name: string;
}

interface RubricStage {
  stageId: string;
  criteria: Array<{ id: string }>;
}

const visitedAnchors = new Set<SimularUsoPart1StepAnchor>();

function step(anchor: SimularUsoPart1StepAnchor, label: string): void {
  visitedAnchors.add(anchor);
  console.info(`${anchor} ${label}`);
}

function prologue(label: string): void {
  console.info(`prólogo: ${label}`);
}

async function request(
  method: string,
  path: string,
  options: {
    token?: string;
    headers?: Record<string, string>;
    body?: unknown;
  } = {},
): Promise<{
  status: number;
  headers: Headers;
  json: unknown;
}> {
  const headers: Record<string, string> = {
    ...(options.headers ?? {}),
  };
  if (options.token !== undefined) {
    headers.authorization = `Bearer ${options.token}`;
  }
  if (options.body !== undefined) {
    headers["content-type"] = "application/json";
  }

  const init: RequestInit = {
    method,
    headers,
  };
  if (options.body !== undefined) {
    init.body = JSON.stringify(options.body);
  }

  const response = await fetch(`${baseUrl}${path}`, init);

  const text = await response.text();
  const json =
    text.length === 0 ? null : (JSON.parse(text) as unknown);

  return { status: response.status, headers: response.headers, json };
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function requireEtag(headers: Headers, label: string): string {
  const etag = headers.get("etag");
  assert(etag, `expected ${label} ETag`);
  return etag;
}

function idFromLocation(headers: Headers, prefix: string): string {
  const location = headers.get("location");
  assert(
    typeof location === "string" && location.startsWith(prefix),
    `expected Location ${prefix}…`,
  );
  return location.slice(prefix.length);
}

function criterionForStage(
  rubric: RubricStage[],
  stageId: string,
): { id: string } {
  const stage = rubric.find((entry) => entry.stageId === stageId);
  const criterion = stage?.criteria[0];
  assert(criterion, `expected criterion for stage ${stageId}`);
  return criterion;
}

async function waitForReady(attempts = 60): Promise<void> {
  for (let i = 0; i < attempts; i += 1) {
    try {
      const live = await request("GET", "/health/live");
      const ready = await request("GET", "/health/ready");
      if (
        live.status === 200 &&
        ready.status === 200 &&
        (ready.json as { status?: string }).status === "ok"
      ) {
        return;
      }
    } catch {
      // retry
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("Backend did not become ready in time");
}

async function main(): Promise<void> {
  console.info("Waiting for backend readiness...");
  await waitForReady();

  prologue("unauthenticated 401");
  const unauthenticated = await request("GET", "/v1/jobs");
  assert(unauthenticated.status === 401, "expected 401 without bearer token");

  prologue("automation createJob denied");
  const denied = await request("POST", "/v1/jobs", {
    token: automationToken,
    headers: { "idempotency-key": `demo-deny-${randomUUID()}` },
    body: { title: "Should Fail" },
  });
  assert(denied.status === 403, "expected automation createJob denial");
  assert(
    (denied.json as ProblemBody).code === "operation_not_allowed",
    "expected operation_not_allowed",
  );

  step("1.1", "Ada cria o Job (draft, só título)");
  const createJob = await request("POST", "/v1/jobs", {
    token: adaToken,
    headers: {
      "idempotency-key": `demo-create-job-${randomUUID()}`,
      "correlation-id": randomUUID(),
    },
    body: { title: "Demo Hiring Flow Role" },
  });
  assert(createJob.status === 201, `createJob failed: ${String(createJob.status)}`);
  const job = createJob.json as {
    id: string;
    status: string;
    hiringProcess: { stages: StageRef[] };
  };
  assert(job.status === "draft", "expected draft Job");
  let stages = job.hiringProcess.stages;
  assert(stages.length === 3, "expected default Screening/Interview/Offer");
  let stageScreening = stages[0];
  let stageInterview = stages[1];
  let stageOffer = stages[2];
  assert(stageScreening && stageInterview && stageOffer, "default stages required");
  let jobEtag = requireEtag(createJob.headers, "createJob");

  step("1.2", "Ada tenta abrir cedo e preenche as Job Sections");
  const openIncomplete = await request("POST", `/v1/jobs/${job.id}/open`, {
    token: adaToken,
    headers: {
      "idempotency-key": `demo-open-incomplete-${randomUUID()}`,
      "if-match": jobEtag,
    },
    body: {},
  });
  assert(openIncomplete.status === 409, "expected 409 on incomplete open");
  assert(
    (openIncomplete.json as ProblemBody).code === "job_incomplete",
    "expected job_incomplete",
  );

  for (const section of JOB_SECTION_UPDATES) {
    const updated = await request("PUT", `/v1/jobs/${job.id}/${section.path}`, {
      token: adaToken,
      headers: {
        "idempotency-key": `demo-${section.path}-${randomUUID()}`,
        "if-match": jobEtag,
      },
      body: section.payload,
    });
    assert(
      updated.status === 200,
      `${section.path} failed: ${String(updated.status)}`,
    );
    jobEtag = requireEtag(updated.headers, section.path);
  }

  step("1.3", "Ada reconfigura o Hiring Process");
  const hiringProcess = await request(
    "PUT",
    `/v1/jobs/${job.id}/hiring-process`,
    {
      token: adaToken,
      headers: {
        "idempotency-key": `demo-hiring-process-${randomUUID()}`,
        "if-match": jobEtag,
      },
      body: {
        stages: [
          { id: stageScreening.id, name: "Screening" },
          { name: "Take-home" },
          { id: stageInterview.id, name: "Interview" },
          { id: stageOffer.id, name: "Offer" },
        ],
      },
    },
  );
  assert(
    hiringProcess.status === 200,
    `hiring-process failed: ${String(hiringProcess.status)}`,
  );
  jobEtag = requireEtag(hiringProcess.headers, "hiring-process");
  stages = (hiringProcess.json as { hiringProcess: { stages: StageRef[] } })
    .hiringProcess.stages;
  assert(stages.length === 4, "expected four stages after reconfigure");
  const nextScreening = stages[0];
  const nextTakehome = stages[1];
  const nextInterview = stages[2];
  const nextOffer = stages[3];
  assert(
    nextScreening && nextTakehome && nextInterview && nextOffer,
    "reconfigured stages required",
  );
  stageScreening = nextScreening;
  const stageTakehome = nextTakehome;
  stageInterview = nextInterview;
  stageOffer = nextOffer;
  assert(stageTakehome.name === "Take-home", "expected Take-home stage");

  step("1.4", "Ada define a Evaluation Rubric");
  const rubricBody = {
    stages: stages.map((stage) => ({
      stageId: stage.id,
      criteria: [
        {
          name: `${stage.name} criterion`,
          description: `Synthetic criterion for ${stage.name}`,
        },
      ],
    })),
  };
  const rubric = await request("PUT", `/v1/jobs/${job.id}/evaluation-rubric`, {
    token: adaToken,
    headers: {
      "idempotency-key": `demo-rubric-${randomUUID()}`,
      "if-match": jobEtag,
    },
    body: rubricBody,
  });
  assert(rubric.status === 200, `rubric failed: ${String(rubric.status)}`);
  jobEtag = requireEtag(rubric.headers, "evaluation-rubric");
  const jobAfterRubric = rubric.json as {
    evaluationRubric: { stages: RubricStage[] };
  };
  const screeningCriterion = criterionForStage(
    jobAfterRubric.evaluationRubric.stages,
    stageScreening.id,
  );
  const interviewCriterion = criterionForStage(
    jobAfterRubric.evaluationRubric.stages,
    stageInterview.id,
  );

  step("1.5", "Ada abre o Job");
  const opened = await request("POST", `/v1/jobs/${job.id}/open`, {
    token: adaToken,
    headers: {
      "idempotency-key": `demo-open-${randomUUID()}`,
      "if-match": jobEtag,
    },
    body: {},
  });
  assert(opened.status === 200, `open failed: ${String(opened.status)}`);
  assert(
    (opened.json as { status: string }).status === "open",
    "expected open Job",
  );
  const openJob = opened.json as {
    id: string;
    status: string;
    screeningQuestions: Array<
      | { id: string; kind: "free_text" }
      | {
          id: string;
          kind: "single_choice";
          options: Array<{ id: string }>;
        }
    >;
  };

  step("1.6", "Ada cria o Candidate");
  const candidate = await request("POST", "/v1/candidates", {
    token: adaToken,
    headers: { "idempotency-key": `demo-candidate-${randomUUID()}` },
    body: {
      name: "Morgan Candidate",
      email: `morgan.candidate.${randomUUID()}@example.invalid`,
    },
  });
  assert(candidate.status === 201, `candidate failed: ${String(candidate.status)}`);
  const candidateId = idFromLocation(candidate.headers, "/v1/candidates/");

  step("1.7", "Ada cria a Application");
  const idempotencyKey = `demo-application-${randomUUID()}`;
  const applicationPayload = {
    candidateId,
    jobId: job.id,
    resumeSnapshot: "Demo resume snapshot text.",
    screeningAnswers: openJob.screeningQuestions.map((question) => {
      if (question.kind === "single_choice") {
        const option = question.options[0];
        assert(option !== undefined, "expected screening option");
        return { questionId: question.id, optionId: option.id };
      }
      return { questionId: question.id, text: "Demo screening answer" };
    }),
  };
  const createdApp = await request("POST", "/v1/applications", {
    token: adaToken,
    headers: { "idempotency-key": idempotencyKey },
    body: applicationPayload,
  });
  assert(
    createdApp.status === 201,
    `application failed: ${String(createdApp.status)}`,
  );
  const applicationId = idFromLocation(
    createdApp.headers,
    "/v1/applications/",
  );
  let appEtag = requireEtag(createdApp.headers, "createApplication");
  assert(
    (createdApp.json as { status: string; currentStageId: string }).status ===
      "active",
    "expected active Application",
  );
  assert(
    (createdApp.json as { currentStageId: string }).currentStageId ===
      stageScreening.id,
    "expected Screening stage",
  );

  prologue("idempotent application replay");
  const replay = await request("POST", "/v1/applications", {
    token: adaToken,
    headers: { "idempotency-key": idempotencyKey },
    body: applicationPayload,
  });
  assert(replay.status === 201, "idempotent replay should return 201");
  assert(
    replay.headers.get("operation-id") ===
      createdApp.headers.get("operation-id"),
    "replay must reuse Operation-Id",
  );

  prologue("stale If-Match loses");
  const staleMove = await request(
    "POST",
    `/v1/applications/${applicationId}/move`,
    {
      token: adaToken,
      headers: {
        "idempotency-key": `demo-stale-move-${randomUUID()}`,
        "if-match": `"application:${applicationId}:999"`,
      },
      body: {
        stageId: stageTakehome.id,
        justification: "Stale move must fail.",
      },
    },
  );
  assert(staleMove.status === 412, "expected 412 on stale If-Match");

  step("1.8", "Ada adiciona uma Application Note");
  const note = await request(
    "POST",
    `/v1/applications/${applicationId}/notes`,
    {
      token: adaToken,
      headers: {
        "idempotency-key": `demo-note-${randomUUID()}`,
        "if-match": appEtag,
      },
      body: {
        stageId: stageScreening.id,
        text: "Currículo alinhado; seguir para avaliação de Screening.",
      },
    },
  );
  assert(note.status === 201, `note failed: ${String(note.status)}`);
  appEtag = requireEtag(note.headers, "note");

  step("1.9", "Ben avalia no Screening");
  const evalScreening = await request(
    "POST",
    `/v1/applications/${applicationId}/evaluations`,
    {
      token: benToken,
      headers: {
        "idempotency-key": `demo-eval-screening-${randomUUID()}`,
        "if-match": appEtag,
      },
      body: {
        recommendation: "yes",
        responses: [
          {
            criterionId: screeningCriterion.id,
            score: 4,
            evidence: "Boa leitura do problema; exemplos concretos.",
          },
        ],
      },
    },
  );
  assert(
    evalScreening.status === 201,
    `screening evaluation failed: ${String(evalScreening.status)}`,
  );
  appEtag = requireEtag(evalScreening.headers, "eval-screening");
  const evalScreeningId = (evalScreening.json as { id: string }).id;
  assert(
    (evalScreening.json as { actorId: string }).actorId ===
      SEED_RECRUITER_BEN.id,
    "expected Ben as evaluation author",
  );

  step("1.10", "Ada move Screening → Take-home");
  const moveTakehome = await request(
    "POST",
    `/v1/applications/${applicationId}/move`,
    {
      token: adaToken,
      headers: {
        "idempotency-key": `demo-move-takehome-${randomUUID()}`,
        "if-match": appEtag,
      },
      body: {
        stageId: stageTakehome.id,
        justification: "Screening ok; enviar exercício Take-home.",
        citedEvaluationIds: [evalScreeningId],
      },
    },
  );
  assert(
    moveTakehome.status === 200,
    `move take-home failed: ${String(moveTakehome.status)}`,
  );
  appEtag = requireEtag(moveTakehome.headers, "move-takehome");

  step("1.11", "Ada move Take-home → Interview");
  const moveInterview = await request(
    "POST",
    `/v1/applications/${applicationId}/move`,
    {
      token: adaToken,
      headers: {
        "idempotency-key": `demo-move-interview-${randomUUID()}`,
        "if-match": appEtag,
      },
      body: {
        stageId: stageInterview.id,
        justification: "Take-home entregue; agendar entrevista.",
      },
    },
  );
  assert(
    moveInterview.status === 200,
    `move interview failed: ${String(moveInterview.status)}`,
  );
  appEtag = requireEtag(moveInterview.headers, "move-interview");

  step("1.12", "Ada registra Interview Record (com Ben)");
  const interview = await request(
    "POST",
    `/v1/applications/${applicationId}/interviews`,
    {
      token: adaToken,
      headers: {
        "idempotency-key": `demo-interview-${randomUUID()}`,
        "if-match": appEtag,
      },
      body: {
        stageId: stageInterview.id,
        summary:
          "Entrevista sintética: desenho de API e trade-offs de consistência.",
        occurredAt: "2026-07-15T15:00:00.000Z",
        participants: [
          { name: "Morgan Candidate", role: "candidate" },
          {
            name: SEED_RECRUITER_ADA.displayName,
            role: "interviewer",
            actorId: SEED_RECRUITER_ADA.id,
          },
          {
            name: SEED_RECRUITER_BEN.displayName,
            role: "interviewer",
            actorId: SEED_RECRUITER_BEN.id,
          },
        ],
      },
    },
  );
  assert(
    interview.status === 201,
    `interview failed: ${String(interview.status)}`,
  );
  appEtag = requireEtag(interview.headers, "interview");

  step("1.13", "Ben avalia no Interview");
  const evalInterview = await request(
    "POST",
    `/v1/applications/${applicationId}/evaluations`,
    {
      token: benToken,
      headers: {
        "idempotency-key": `demo-eval-interview-${randomUUID()}`,
        "if-match": appEtag,
      },
      body: {
        recommendation: "strong_yes",
        responses: [
          {
            criterionId: interviewCriterion.id,
            score: 5,
            evidence: "Explicou trade-offs com exemplos do exercício.",
          },
        ],
      },
    },
  );
  assert(
    evalInterview.status === 201,
    `interview evaluation failed: ${String(evalInterview.status)}`,
  );
  appEtag = requireEtag(evalInterview.headers, "eval-interview");
  const evalInterviewId = (evalInterview.json as { id: string }).id;

  step("1.14", "Ada move Interview → Offer");
  const moveOffer = await request(
    "POST",
    `/v1/applications/${applicationId}/move`,
    {
      token: adaToken,
      headers: {
        "idempotency-key": `demo-move-offer-${randomUUID()}`,
        "if-match": appEtag,
      },
      body: {
        stageId: stageOffer.id,
        justification: "Entrevista forte; preparar oferta.",
        citedEvaluationIds: [evalInterviewId],
      },
    },
  );
  assert(
    moveOffer.status === 200,
    `move offer failed: ${String(moveOffer.status)}`,
  );
  appEtag = requireEtag(moveOffer.headers, "move-offer");

  step("1.15", "Ada contrata (hire)");
  const hire = await request(
    "POST",
    `/v1/applications/${applicationId}/hire`,
    {
      token: adaToken,
      headers: {
        "idempotency-key": `demo-hire-${randomUUID()}`,
        "if-match": appEtag,
      },
      body: {
        justification: "Aprovado no processo Demo Hiring Flow Role.",
        citedEvaluationIds: [evalInterviewId],
      },
    },
  );
  assert(hire.status === 200, `hire failed: ${String(hire.status)}`);
  const hired = hire.json as {
    application: { status: string; currentStageId: string; version: number };
    decision: { kind: string };
  };
  assert(hired.application.status === "hired", "application should be hired");
  assert(hired.decision.kind === "hire", "expected hire decision");
  assert(
    hired.application.currentStageId === stageOffer.id,
    "hire must keep Offer stage",
  );

  step("1.16", "Conferência de leitura");
  const detail = await request("GET", `/v1/applications/${applicationId}`, {
    token: adaToken,
  });
  assert(detail.status === 200, "get application failed");
  const detailBody = detail.json as {
    status: string;
    currentStageId: string;
    stageTransitions: unknown[];
    decisions: unknown[];
    evaluations: unknown[];
    interviews: unknown[];
    notes: unknown[];
  };
  assert(detailBody.status === "hired", "detail status hired");
  assert(detailBody.stageTransitions.length >= 3, "expected stage transitions");
  assert(detailBody.decisions.length >= 1, "expected decisions");
  assert(detailBody.evaluations.length >= 2, "expected evaluations");
  assert(detailBody.interviews.length >= 1, "expected interview");
  assert(detailBody.notes.length >= 1, "expected note");

  const jobs = await request("GET", "/v1/jobs?status=open", {
    token: adaToken,
  });
  assert(jobs.status === 200, "list jobs failed");

  const apps = await request(
    "GET",
    `/v1/applications?jobId=${job.id}&status=hired`,
    { token: adaToken },
  );
  assert(apps.status === 200, "list applications failed");

  const audit = await request(
    "GET",
    `/v1/audit-entries?operationName=hireApplication&result=succeeded`,
    { token: adaToken },
  );
  assert(audit.status === 200, "list audit entries failed");
  const auditPage = audit.json as { data: unknown[] };
  assert(auditPage.data.length > 0, "expected hireApplication audit entries");

  for (const anchor of SIMULAR_USO_PART1_STEP_ANCHORS) {
    assert(visitedAnchors.has(anchor), `demo missed step ${anchor}`);
  }

  console.info("Demonstration flow completed successfully");
  console.info(
    JSON.stringify(
      {
        jobId: job.id,
        applicationId,
        hiredVersion: hired.application.version,
        auditHits: auditPage.data.length,
      },
      null,
      2,
    ),
  );
}

main().catch((error: unknown) => {
  console.error("Demonstration failed", error);
  process.exitCode = 1;
});
