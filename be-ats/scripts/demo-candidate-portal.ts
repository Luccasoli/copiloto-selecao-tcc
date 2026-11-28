/**
 * Feature validation walkthrough for the Candidate Portal backend surface.
 * Not part of the história operacional onboarding demo (ADR 0003 / npm run demo).
 * Pattern for support features: npm run demo:candidate-portal against a seeded API.
 *
 * OTP capture: /v1/candidate-access/last-challenge is a demo/test-only endpoint that
 * returns the most recently issued access challenge (email + plaintext OTP). It is only
 * registered when the backend is wired with a captureLastAccessChallenge dependency
 * (see src/bootstrap/main.ts), which is the case for the seeded local API this demo runs against.
 */
import { randomUUID } from "node:crypto";

import { OPENAPI_EXAMPLES } from "../src/adapters/http/openapi-examples.js";
import { SEED_RECRUITER_ADA } from "../src/demo/seed-constants.js";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const adaToken =
  process.env.DEMO_RECRUITER_TOKEN ?? SEED_RECRUITER_ADA.token;

const JOB_SECTION_UPDATES = [
  { path: "basics", payload: OPENAPI_EXAMPLES.updateJobBasicsRequest },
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
  { path: "hiring-team", payload: OPENAPI_EXAMPLES.updateJobHiringTeamRequest },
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

type ScreeningQuestionRef =
  | { id: string; kind: "free_text" }
  | {
      id: string;
      kind: "single_choice";
      options: Array<{ id: string; label: string }>;
      eliminatory: boolean;
      passingOptionIds: string[];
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
  const json = text.length === 0 ? null : (JSON.parse(text) as unknown);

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
    location !== null && location.startsWith(prefix),
    `expected Location ${prefix}`,
  );
  return location.slice(prefix.length);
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

async function requestCandidateAccess(email: string): Promise<void> {
  const response = await request("POST", "/v1/candidate-access/request", {
    headers: { "idempotency-key": `demo-cp-request-${randomUUID()}` },
    body: { email },
  });
  assert(
    response.status === 201,
    `requestCandidateAccess failed: ${String(response.status)}`,
  );
}

async function readLastChallenge(email: string): Promise<string> {
  const response = await request("GET", "/v1/candidate-access/last-challenge");
  assert(
    response.status === 200,
    `last-challenge failed: ${String(response.status)}`,
  );
  const body = response.json as { email: string; token: string };
  assert(body.email === email, "expected last-challenge to match requested email");
  return body.token;
}

async function verifyCandidateAccess(input: {
  email: string;
  token: string;
  name: string;
}): Promise<{ candidateId: string; sessionToken: string }> {
  const response = await request("POST", "/v1/candidate-access/verify", {
    headers: { "idempotency-key": `demo-cp-verify-${randomUUID()}` },
    body: input,
  });
  assert(
    response.status === 201,
    `verifyCandidateAccess failed: ${String(response.status)}`,
  );
  return response.json as { candidateId: string; sessionToken: string };
}

async function main(): Promise<void> {
  console.info("Waiting for backend readiness...");
  await waitForReady();
  console.info("Candidate Portal backend walkthrough (demo:candidate-portal)");

  step("cp.1", "Ada cria e configura um Job aberto com Candidate Form eliminatório");
  const createJob = await request("POST", "/v1/jobs", {
    token: adaToken,
    headers: {
      "idempotency-key": `demo-cp-create-job-${randomUUID()}`,
      "correlation-id": randomUUID(),
    },
    body: { title: "Candidate Portal Demo Role" },
  });
  assert(createJob.status === 201, `createJob failed: ${String(createJob.status)}`);
  const job = createJob.json as {
    id: string;
    status: string;
    hiringProcess: { stages: StageRef[] };
  };
  let etag = requireEtag(createJob.headers, "createJob");
  const stages = job.hiringProcess.stages;
  assert(stages.length >= 1, "expected default Hiring Process stages");

  for (const section of JOB_SECTION_UPDATES) {
    const updated = await request("PUT", `/v1/jobs/${job.id}/${section.path}`, {
      token: adaToken,
      headers: {
        "idempotency-key": `demo-cp-${section.path}-${randomUUID()}`,
        "if-match": etag,
      },
      body: section.payload,
    });
    assert(
      updated.status === 200,
      `job ${section.path} failed: ${String(updated.status)}`,
    );
    etag = requireEtag(updated.headers, `job ${section.path}`);
  }

  const rubric = await request("PUT", `/v1/jobs/${job.id}/evaluation-rubric`, {
    token: adaToken,
    headers: {
      "idempotency-key": `demo-cp-rubric-${randomUUID()}`,
      "if-match": etag,
    },
    body: {
      stages: stages.map((stage) => ({
        stageId: stage.id,
        criteria: [
          {
            name: `${stage.name} criterion`,
            description: `Synthetic criterion for ${stage.name}`,
          },
        ],
      })),
    },
  });
  assert(rubric.status === 200, `rubric failed: ${String(rubric.status)}`);
  etag = requireEtag(rubric.headers, "evaluation-rubric");

  const opened = await request("POST", `/v1/jobs/${job.id}/open`, {
    token: adaToken,
    headers: {
      "idempotency-key": `demo-cp-open-${randomUUID()}`,
      "if-match": etag,
    },
    body: {},
  });
  assert(opened.status === 200, `open failed: ${String(opened.status)}`);
  const openJob = opened.json as {
    id: string;
    status: string;
    screeningQuestions: ScreeningQuestionRef[];
  };
  assert(openJob.status === "open", "expected open Job");
  const freeText = openJob.screeningQuestions.find(
    (question) => question.kind === "free_text",
  );
  const choice = openJob.screeningQuestions.find(
    (question) => question.kind === "single_choice",
  );
  assert(freeText !== undefined, "expected free_text on open Job");
  assert(choice !== undefined, "expected single_choice on open Job");
  const passingOption = choice.options.find((option) =>
    choice.passingOptionIds.includes(option.id),
  );
  const failingOption = choice.options.find(
    (option) => !choice.passingOptionIds.includes(option.id),
  );
  assert(passingOption !== undefined, "expected passing option");
  assert(failingOption !== undefined, "expected failing option");

  step("cp.2", "Candidata solicita acesso, captura OTP e verifica sessão");
  const activeEmail = `active.candidate.${randomUUID()}@example.invalid`;
  await requestCandidateAccess(activeEmail);
  const activeToken = await readLastChallenge(activeEmail);
  const activeSession = await verifyCandidateAccess({
    email: activeEmail,
    token: activeToken,
    name: "Active Candidate",
  });

  step("cp.3", "Candidata consulta apply projection com Screening Questions redigidas");
  const projection = await request("GET", `/v1/jobs/${openJob.id}/apply`, {
    token: activeSession.sessionToken,
  });
  assert(
    projection.status === 200,
    `apply projection failed: ${String(projection.status)}`,
  );
  const projectionBody = projection.json as {
    jobId: string;
    screeningQuestions: unknown[];
  };
  assert(projectionBody.jobId === openJob.id, "expected apply projection for Job");
  for (const question of projectionBody.screeningQuestions) {
    assert(
      !("eliminatory" in (question as object)),
      "apply projection must not disclose eliminatory metadata",
    );
    assert(
      !("passingOptionIds" in (question as object)),
      "apply projection must not disclose passingOptionIds",
    );
  }

  step("cp.4", "Candidata cria Application active com respostas válidas (passing)");
  const activeCreate = await request("POST", "/v1/candidate-applications", {
    token: activeSession.sessionToken,
    headers: { "idempotency-key": `demo-cp-create-active-${randomUUID()}` },
    body: {
      jobId: openJob.id,
      resumeSnapshot:
        OPENAPI_EXAMPLES.createCandidateApplicationRequest.resumeSnapshot,
      screeningAnswers: [
        {
          questionId: freeText.id,
          text: "Yes — eligible to work remotely from Brazil.",
        },
        { questionId: choice.id, optionId: passingOption.id },
      ],
    },
  });
  assert(
    activeCreate.status === 201,
    `active create failed: ${String(activeCreate.status)}`,
  );
  const activeApplicationId = idFromLocation(
    activeCreate.headers,
    "/v1/me/applications/",
  );
  const activeApp = activeCreate.json as {
    status: string;
    screeningKnockout: boolean;
  };
  assert(activeApp.status === "active", "expected active Application");
  assert(!activeApp.screeningKnockout, "active Application must not be a knockout");

  step("cp.5", "Segunda candidata é eliminada (screening knockout) na criação");
  const knockoutEmail = `knockout.candidate.${randomUUID()}@example.invalid`;
  await requestCandidateAccess(knockoutEmail);
  const knockoutToken = await readLastChallenge(knockoutEmail);
  const knockoutSession = await verifyCandidateAccess({
    email: knockoutEmail,
    token: knockoutToken,
    name: "Knockout Candidate",
  });

  const knockoutCreate = await request("POST", "/v1/candidate-applications", {
    token: knockoutSession.sessionToken,
    headers: { "idempotency-key": `demo-cp-create-knockout-${randomUUID()}` },
    body: {
      jobId: openJob.id,
      resumeSnapshot:
        OPENAPI_EXAMPLES.createCandidateApplicationKnockoutRequest
          .resumeSnapshot,
      screeningAnswers: [
        {
          questionId: freeText.id,
          text: "Yes — eligible to work remotely from Brazil.",
        },
        { questionId: choice.id, optionId: failingOption.id },
      ],
    },
  });
  assert(
    knockoutCreate.status === 201,
    `knockout create failed: ${String(knockoutCreate.status)}`,
  );
  const knockoutApplicationId = idFromLocation(
    knockoutCreate.headers,
    "/v1/me/applications/",
  );
  const knockoutApp = knockoutCreate.json as {
    status: string;
    screeningKnockout: boolean;
  };
  assert(knockoutApp.status === "rejected", "expected rejected Application");
  assert(knockoutApp.screeningKnockout, "expected screeningKnockout signal");

  step("cp.6", "Cada candidata lista e consulta apenas suas próprias Applications");
  const activeList = await request("GET", "/v1/me/applications", {
    token: activeSession.sessionToken,
  });
  assert(activeList.status === 200, `list failed: ${String(activeList.status)}`);
  const activeListBody = activeList.json as {
    data: Array<{ id: string }>;
  };
  assert(
    activeListBody.data.some((item) => item.id === activeApplicationId),
    "expected active candidate's own Application in list",
  );
  assert(
    !activeListBody.data.some((item) => item.id === knockoutApplicationId),
    "active candidate must not see other candidates' Applications",
  );

  const activeGet = await request(
    "GET",
    `/v1/me/applications/${activeApplicationId}`,
    { token: activeSession.sessionToken },
  );
  assert(activeGet.status === 200, `get failed: ${String(activeGet.status)}`);

  const knockoutList = await request("GET", "/v1/me/applications", {
    token: knockoutSession.sessionToken,
  });
  assert(
    knockoutList.status === 200,
    `knockout list failed: ${String(knockoutList.status)}`,
  );
  const knockoutListBody = knockoutList.json as {
    data: Array<{ id: string; screeningKnockout: boolean }>;
  };
  assert(
    knockoutListBody.data.some(
      (item) => item.id === knockoutApplicationId && item.screeningKnockout,
    ),
    "expected knockout Application in knockoutee's list",
  );

  const knockoutGet = await request(
    "GET",
    `/v1/me/applications/${knockoutApplicationId}`,
    { token: knockoutSession.sessionToken },
  );
  assert(
    knockoutGet.status === 200,
    `knockout get failed: ${String(knockoutGet.status)}`,
  );
  assert(
    (knockoutGet.json as { screeningKnockout: boolean }).screeningKnockout,
    "knockout detail must expose screeningKnockout",
  );

  const crossGet = await request(
    "GET",
    `/v1/me/applications/${knockoutApplicationId}`,
    { token: activeSession.sessionToken },
  );
  assert(
    crossGet.status === 404,
    "expected 404 when reading another candidate's Application",
  );

  step("cp.7", "Uniqueness bloqueia segunda Application para o mesmo Job");
  const conflict = await request("POST", "/v1/candidate-applications", {
    token: activeSession.sessionToken,
    headers: { "idempotency-key": `demo-cp-conflict-${randomUUID()}` },
    body: {
      jobId: openJob.id,
      resumeSnapshot: "Retry with better answers must still conflict.",
      screeningAnswers: [
        { questionId: freeText.id, text: "Retry text" },
        { questionId: choice.id, optionId: passingOption.id },
      ],
    },
  });
  assert(conflict.status === 409, "expected 409 on second create");
  assert(
    (conflict.json as ProblemBody).code === "application_conflict",
    "expected application_conflict on retry",
  );

  const existing = await request(
    "GET",
    `/v1/me/applications/${activeApplicationId}`,
    { token: activeSession.sessionToken },
  );
  assert(
    existing.status === 200,
    "existing Application must remain reachable after conflict",
  );

  console.info("demo:candidate-portal passed");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
