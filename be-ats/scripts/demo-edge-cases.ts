/**
 * Edge-cases walkthrough against the synthetic seed (simular-uso edge-cases).
 * Not part of the história operacional onboarding demo (ADR 0003 / npm run demo).
 * Mutates seed state (reopen, evaluation supersede); re-seed to repeat.
 */
import { randomUUID } from "node:crypto";

import {
  SEED_AUTOMATION,
  SEED_INACTIVE_RECRUITER,
  SEED_RECRUITER_ADA,
} from "../src/demo/seed-constants.js";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const adaToken =
  process.env.DEMO_RECRUITER_TOKEN ?? SEED_RECRUITER_ADA.token;
const automationToken =
  process.env.DEMO_AUTOMATION_TOKEN ?? SEED_AUTOMATION.token;
const danaToken =
  process.env.DEMO_DANA_TOKEN ?? SEED_INACTIVE_RECRUITER.token;

interface ProblemBody {
  code?: string;
}

type ScreeningQuestionRef =
  | { id: string; kind: "free_text" }
  | {
      id: string;
      kind: "single_choice";
      options: Array<{ id: string }>;
    };

function step(anchor: string, label: string): void {
  console.info(`${anchor} ${label}`);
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

function problemCode(json: unknown): string | undefined {
  return (json as ProblemBody).code;
}

function screeningAnswersFor(
  questions: ScreeningQuestionRef[],
): Array<{ questionId: string; text: string } | { questionId: string; optionId: string }> {
  return questions.map((question) => {
    if (question.kind === "single_choice") {
      const option = question.options[0];
      assert(option !== undefined, "expected screening option");
      return { questionId: question.id, optionId: option.id };
    }
    return { questionId: question.id, text: "edge-cases probe answer" };
  });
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

async function findJobIdByTitle(
  status: string,
  title: string,
): Promise<string> {
  const listed = await request("GET", `/v1/jobs?status=${status}&limit=100`, {
    token: adaToken,
  });
  assert(listed.status === 200, `list jobs ${status} failed`);
  const ids = (listed.json as { data: Array<{ id: string }> }).data.map(
    (row) => row.id,
  );
  for (const id of ids) {
    const detail = await request("GET", `/v1/jobs/${id}`, { token: adaToken });
    assert(detail.status === 200, `getJob ${id} failed`);
    if ((detail.json as { title: string }).title === title) {
      return id;
    }
  }
  throw new Error(`Job not found: status=${status} title=${title}`);
}

async function findApplicationId(
  jobId: string,
  status: string,
): Promise<string> {
  const listed = await request(
    "GET",
    `/v1/applications?jobId=${jobId}&status=${status}&limit=100`,
    { token: adaToken },
  );
  assert(listed.status === 200, `list applications ${status} failed`);
  const first = (listed.json as { data: Array<{ id: string }> }).data[0];
  assert(first !== undefined, `no Application with status ${status}`);
  return first.id;
}

async function findOptionalApplicationId(
  jobId: string,
  status: string,
): Promise<string | null> {
  const listed = await request(
    "GET",
    `/v1/applications?jobId=${jobId}&status=${status}&limit=100`,
    { token: adaToken },
  );
  assert(listed.status === 200, `list applications ${status} failed`);
  return (listed.json as { data: Array<{ id: string }> }).data[0]?.id ?? null;
}

async function main(): Promise<void> {
  console.info("Waiting for backend readiness...");
  await waitForReady();
  console.info("Edge-cases walkthrough against seed (demo:edge-cases)");

  step("e.0", "Localizar Jobs e Applications do seed");
  const draftJobId = await findJobIdByTitle("draft", "Synthetic Draft Role");
  const openJobId = await findJobIdByTitle("open", "Senior Backend Engineer (Platform)");
  const closedJobId = await findJobIdByTitle("closed", "Synthetic Closed Role");
  const seedActiveAppId = await findApplicationId(openJobId, "active");
  const seedHiredAppId = await findApplicationId(openJobId, "hired");
  const seedReopenAppId =
    (await findOptionalApplicationId(openJobId, "rejected")) ??
    (await findOptionalApplicationId(openJobId, "withdrawn"));
  assert(
    seedReopenAppId !== null,
    "expected a rejected or withdrawn Application to reopen",
  );

  const caseyList = await request("GET", "/v1/candidates?q=Casey&limit=10", {
    token: adaToken,
  });
  assert(caseyList.status === 200, "list Casey failed");
  const caseyId = (caseyList.json as { data: Array<{ id: string }> }).data[0]
    ?.id;
  assert(caseyId !== undefined, "expected Casey Candidate in seed");

  step("e.1", "Draft não recebe Application");
  const appOnDraft = await request("POST", "/v1/applications", {
    token: adaToken,
    headers: { "idempotency-key": `demo-ec-app-draft-${randomUUID()}` },
    body: {
      candidateId: caseyId,
      jobId: draftJobId,
      resumeSnapshot: "Tentativa inválida em Job draft.",
      screeningAnswers: [],
    },
  });
  assert(appOnDraft.status === 409, "expected 409 on draft Application");
  assert(problemCode(appOnDraft.json) === "job_not_open", "expected job_not_open");

  step("e.2", "Draft incompleto não abre");
  const draftGet = await request("GET", `/v1/jobs/${draftJobId}`, {
    token: adaToken,
  });
  assert(draftGet.status === 200, "get draft Job failed");
  const openIncomplete = await request("POST", `/v1/jobs/${draftJobId}/open`, {
    token: adaToken,
    headers: {
      "idempotency-key": `demo-ec-open-incomplete-${randomUUID()}`,
      "if-match": requireEtag(draftGet.headers, "draft Job"),
    },
    body: {},
  });
  assert(openIncomplete.status === 409, "expected 409 on incomplete open");
  assert(
    problemCode(openIncomplete.json) === "job_incomplete",
    "expected job_incomplete",
  );

  step("e.3", "Closed não recebe Application nova");
  const appOnClosed = await request("POST", "/v1/applications", {
    token: adaToken,
    headers: { "idempotency-key": `demo-ec-app-closed-${randomUUID()}` },
    body: {
      candidateId: caseyId,
      jobId: closedJobId,
      resumeSnapshot: "Tentativa inválida em Job closed.",
      screeningAnswers: [],
    },
  });
  assert(appOnClosed.status === 409, "expected 409 on closed Application");
  assert(problemCode(appOnClosed.json) === "job_not_open", "expected job_not_open");

  step("e.4", "Hiring Process congelado após 1ª Application");
  const openGet = await request("GET", `/v1/jobs/${openJobId}`, {
    token: adaToken,
  });
  assert(openGet.status === 200, "get open Job failed");
  const openJob = openGet.json as {
    hiringProcess: { stages: Array<{ id: string }> };
    screeningQuestions: ScreeningQuestionRef[];
  };
  const screeningStageId = openJob.hiringProcess.stages[0]?.id;
  assert(screeningStageId !== undefined, "expected Screening stage");
  const frozen = await request("PUT", `/v1/jobs/${openJobId}/hiring-process`, {
    token: adaToken,
    headers: {
      "idempotency-key": `demo-ec-frozen-${randomUUID()}`,
      "if-match": requireEtag(openGet.headers, "open Job"),
    },
    body: {
      stages: [{ id: screeningStageId, name: "Should Not Rename" }],
    },
  });
  assert(frozen.status === 409, "expected 409 on frozen reconfigure");
  assert(
    problemCode(frozen.json) === "configuration_frozen",
    "expected configuration_frozen",
  );

  step("e.5", "Move só se Application active");
  const hiredDetail = await request("GET", `/v1/applications/${seedHiredAppId}`, {
    token: adaToken,
  });
  assert(hiredDetail.status === 200, "get hired Application failed");
  const hired = hiredDetail.json as {
    currentStageId: string;
    job: { hiringProcess: { stages: Array<{ id: string }> } };
  };
  const otherStage =
    hired.job.hiringProcess.stages.find(
      (stage) => stage.id !== hired.currentStageId,
    )?.id ?? hired.job.hiringProcess.stages[0]?.id;
  assert(otherStage !== undefined, "expected another Stage");
  const moveHired = await request(
    "POST",
    `/v1/applications/${seedHiredAppId}/move`,
    {
      token: adaToken,
      headers: {
        "idempotency-key": `demo-ec-move-hired-${randomUUID()}`,
        "if-match": requireEtag(hiredDetail.headers, "hired Application"),
      },
      body: {
        stageId: otherStage,
        justification: "Não deveria mover Application hired.",
      },
    },
  );
  assert(moveHired.status === 409, "expected 409 moving hired Application");
  assert(
    problemCode(moveHired.json) === "application_not_active",
    "expected application_not_active",
  );

  step("e.6", "Reopen de Application terminal");
  const terminalDetail = await request(
    "GET",
    `/v1/applications/${seedReopenAppId}`,
    { token: adaToken },
  );
  assert(terminalDetail.status === 200, "get terminal Application failed");
  const terminalStatus = (terminalDetail.json as { status: string }).status;
  assert(
    terminalStatus === "rejected" || terminalStatus === "withdrawn",
    `expected rejected/withdrawn, got ${terminalStatus}`,
  );
  const reopened = await request(
    "POST",
    `/v1/applications/${seedReopenAppId}/reopen`,
    {
      token: adaToken,
      headers: {
        "idempotency-key": `demo-ec-reopen-${randomUUID()}`,
        "if-match": requireEtag(terminalDetail.headers, "terminal Application"),
      },
      body: {
        justification: "Reabrir para nova consideração sintética.",
      },
    },
  );
  assert(reopened.status === 200, `reopen failed: ${String(reopened.status)}`);
  assert(
    (reopened.json as { application: { status: string } }).application
      .status === "active",
    "expected reopened Application active",
  );

  step("e.7", "Evaluation supersede (mesmo autor, mesmo Stage)");
  const activeDetail = await request(
    "GET",
    `/v1/applications/${seedActiveAppId}`,
    { token: adaToken },
  );
  assert(activeDetail.status === 200, "get active Application failed");
  const active = activeDetail.json as {
    currentStageId: string;
    version: number;
    job: {
      evaluationRubric: {
        stages: Array<{ stageId: string; criteria: Array<{ id: string }> }>;
      };
    };
  };
  const criterionId = active.job.evaluationRubric.stages.find(
    (stage) => stage.stageId === active.currentStageId,
  )?.criteria[0]?.id;
  assert(criterionId !== undefined, "expected criterion on current Stage");
  let activeEtag = requireEtag(activeDetail.headers, "active Application");
  const firstEval = await request(
    "POST",
    `/v1/applications/${seedActiveAppId}/evaluations`,
    {
      token: adaToken,
      headers: {
        "idempotency-key": `demo-ec-eval-1-${randomUUID()}`,
        "if-match": activeEtag,
      },
      body: {
        recommendation: "yes",
        responses: [
          {
            criterionId,
            score: 3,
            evidence: "Primeira avaliação sintética (edge-cases demo).",
          },
        ],
      },
    },
  );
  assert(firstEval.status === 201, `first evaluation failed: ${String(firstEval.status)}`);
  const eval1Id = (firstEval.json as { id: string }).id;
  activeEtag = requireEtag(firstEval.headers, "after first evaluation");
  const supersede = await request(
    "POST",
    `/v1/applications/${seedActiveAppId}/evaluations`,
    {
      token: adaToken,
      headers: {
        "idempotency-key": `demo-ec-eval-2-${randomUUID()}`,
        "if-match": activeEtag,
      },
      body: {
        recommendation: "strong_yes",
        supersedesEvaluationId: eval1Id,
        responses: [
          {
            criterionId,
            score: 4,
            evidence: "Correção sintética da avaliação (edge-cases demo).",
          },
        ],
      },
    },
  );
  assert(supersede.status === 201, `supersede failed: ${String(supersede.status)}`);
  assert(
    (supersede.json as { supersedesEvaluationId: string | null })
      .supersedesEvaluationId === eval1Id,
    "expected supersedesEvaluationId",
  );

  step("e.8", "Automation fora do permitido");
  const autoCreateJob = await request("POST", "/v1/jobs", {
    token: automationToken,
    headers: { "idempotency-key": `demo-ec-auto-job-${randomUUID()}` },
    body: { title: "Should Fail" },
  });
  assert(autoCreateJob.status === 403, "expected 403 for automation createJob");
  assert(
    problemCode(autoCreateJob.json) === "operation_not_allowed",
    "expected operation_not_allowed",
  );
  const autoListCandidates = await request("GET", "/v1/candidates?limit=5", {
    token: automationToken,
  });
  assert(
    autoListCandidates.status === 200,
    "automation should list Candidates",
  );

  step("e.9", "Recruiter inativo (Dana)");
  const danaList = await request("GET", "/v1/jobs?limit=5", {
    token: danaToken,
  });
  assert(
    danaList.status === 401 || danaList.status === 403,
    "expected 401/403 for inactive recruiter",
  );
  assert(
    problemCode(danaList.json) === "unauthenticated" ||
      problemCode(danaList.json) === "operation_not_allowed",
    "expected unauthenticated or operation_not_allowed for Dana",
  );

  step("e.10", "Email de Candidate duplicado");
  const dupEmail = await request("POST", "/v1/candidates", {
    token: adaToken,
    headers: { "idempotency-key": `demo-ec-dup-email-${randomUUID()}` },
    body: {
      name: "Casey Clone",
      email: "casey.candidate@example.invalid",
    },
  });
  assert(dupEmail.status === 409, "expected 409 on duplicate email");
  assert(problemCode(dupEmail.json) === "email_conflict", "expected email_conflict");

  step("e.11", "Application duplicada (mesmo Candidate + Job)");
  const openJobFresh = await request("GET", `/v1/jobs/${openJobId}`, {
    token: adaToken,
  });
  assert(openJobFresh.status === 200, "get open Job for conflict probe failed");
  const dupApp = await request("POST", "/v1/applications", {
    token: adaToken,
    headers: { "idempotency-key": `demo-ec-dup-app-${randomUUID()}` },
    body: {
      candidateId: caseyId,
      jobId: openJobId,
      resumeSnapshot: "Segunda tentativa inválida.",
      screeningAnswers: screeningAnswersFor(
        (openJobFresh.json as { screeningQuestions: ScreeningQuestionRef[] })
          .screeningQuestions,
      ),
    },
  });
  assert(dupApp.status === 409, "expected 409 on duplicate Application");
  assert(
    problemCode(dupApp.json) === "application_conflict",
    "expected application_conflict",
  );

  step("e.12", "Audit list");
  const audit = await request(
    "GET",
    `/v1/audit-entries?actorId=${SEED_RECRUITER_ADA.id}&limit=20`,
    { token: adaToken },
  );
  assert(audit.status === 200, "list audit-entries failed");
  assert(
    (audit.json as { data: unknown[] }).data.length > 0,
    "expected audit entries for Ada",
  );

  console.info("demo:edge-cases passed");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
