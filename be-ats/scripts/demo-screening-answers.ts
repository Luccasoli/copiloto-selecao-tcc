/**
 * Feature validation walkthrough for Screening Question answers + eliminatory knockout.
 * Not part of the história operacional onboarding demo (ADR 0003 / npm run demo).
 * Pattern for support features: npm run demo:screening-answers against a seeded API.
 */
import { randomUUID } from "node:crypto";

import { OPENAPI_EXAMPLES } from "../src/adapters/http/openapi-examples.js";
import { SEED_RECRUITER_ADA } from "../src/demo/seed-constants.js";

const SCREENING_KNOCKOUT_JUSTIFICATION =
  "Screening knockout: eliminatory answer outside the passing set.";

const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const adaToken =
  process.env.DEMO_RECRUITER_TOKEN ?? SEED_RECRUITER_ADA.token;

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
  assert(location !== null && location.startsWith(prefix), `expected Location ${prefix}`);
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

async function main(): Promise<void> {
  console.info("Waiting for backend readiness...");
  await waitForReady();
  console.info(
    "Screening answers + eliminatory knockout walkthrough (demo:screening-answers)",
  );

  step("s.1", "Ada cria um Job draft e configura free-text + eliminatory single-choice");
  const createJob = await request("POST", "/v1/jobs", {
    token: adaToken,
    headers: {
      "idempotency-key": `demo-sa-create-job-${randomUUID()}`,
      "correlation-id": randomUUID(),
    },
    body: { title: "Screening Answers Demo Role" },
  });
  assert(createJob.status === 201, `createJob failed: ${String(createJob.status)}`);
  const job = createJob.json as {
    id: string;
    status: string;
    hiringProcess: { stages: StageRef[] };
  };
  assert(job.status === "draft", "expected draft Job");
  let etag = requireEtag(createJob.headers, "createJob");
  const stages = job.hiringProcess.stages;
  assert(stages.length >= 1, "expected default Hiring Process stages");

  for (const section of JOB_SECTION_UPDATES) {
    const updated = await request("PUT", `/v1/jobs/${job.id}/${section.path}`, {
      token: adaToken,
      headers: {
        "idempotency-key": `demo-sa-${section.path}-${randomUUID()}`,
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

  const afterForm = await request("GET", `/v1/jobs/${job.id}`, {
    token: adaToken,
  });
  assert(afterForm.status === 200, "expected getJob after Candidate Form");
  const formQuestions = (
    afterForm.json as { screeningQuestions: ScreeningQuestionRef[] }
  ).screeningQuestions;
  assert(
    formQuestions.some((question) => question.kind === "free_text"),
    "expected free_text Screening Question",
  );
  assert(
    formQuestions.some(
      (question) =>
        question.kind === "single_choice" && question.eliminatory,
    ),
    "expected eliminatory single_choice Screening Question",
  );

  step("s.2", "Ada define a Evaluation Rubric e abre o Job");
  const rubric = await request("PUT", `/v1/jobs/${job.id}/evaluation-rubric`, {
    token: adaToken,
    headers: {
      "idempotency-key": `demo-sa-rubric-${randomUUID()}`,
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
      "idempotency-key": `demo-sa-open-${randomUUID()}`,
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
  const firstStageId = stages[0]?.id;
  assert(firstStageId !== undefined, "expected first Stage");

  step("s.3", "Ada cria Application active com respostas válidas (passing)");
  const activeCandidate = await request("POST", "/v1/candidates", {
    token: adaToken,
    headers: { "idempotency-key": `demo-sa-candidate-active-${randomUUID()}` },
    body: {
      name: "Active Screenee",
      email: `active.screenee.${randomUUID()}@example.invalid`,
    },
  });
  assert(
    activeCandidate.status === 201,
    `active candidate failed: ${String(activeCandidate.status)}`,
  );
  const activeCandidateId = idFromLocation(
    activeCandidate.headers,
    "/v1/candidates/",
  );

  const activeCreate = await request("POST", "/v1/applications", {
    token: adaToken,
    headers: { "idempotency-key": `demo-sa-app-active-${randomUUID()}` },
    body: {
      candidateId: activeCandidateId,
      jobId: openJob.id,
      resumeSnapshot: OPENAPI_EXAMPLES.createApplicationRequest.resumeSnapshot,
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
  const activeApp = activeCreate.json as {
    id: string;
    status: string;
    currentStageId: string;
    screeningAnswers: unknown[];
  };
  assert(activeApp.status === "active", "expected active Application");
  assert(
    activeApp.currentStageId === firstStageId,
    "active Application must start at first Stage",
  );
  assert(
    activeApp.screeningAnswers.length === 2,
    "expected two screening answers on active Application",
  );

  step("s.4", "Ada cria Application knockout-rejected com opção eliminatória");
  const knockoutCandidate = await request("POST", "/v1/candidates", {
    token: adaToken,
    headers: {
      "idempotency-key": `demo-sa-candidate-knockout-${randomUUID()}`,
    },
    body: {
      name: "Knockout Screenee",
      email: `knockout.screenee.${randomUUID()}@example.invalid`,
    },
  });
  assert(
    knockoutCandidate.status === 201,
    `knockout candidate failed: ${String(knockoutCandidate.status)}`,
  );
  const knockoutCandidateId = idFromLocation(
    knockoutCandidate.headers,
    "/v1/candidates/",
  );

  const knockoutAnswers = [
    {
      questionId: freeText.id,
      text: "Yes — eligible to work remotely from Brazil.",
    },
    { questionId: choice.id, optionId: failingOption.id },
  ];
  const knockoutCreate = await request("POST", "/v1/applications", {
    token: adaToken,
    headers: { "idempotency-key": `demo-sa-app-knockout-${randomUUID()}` },
    body: {
      candidateId: knockoutCandidateId,
      jobId: openJob.id,
      resumeSnapshot:
        OPENAPI_EXAMPLES.createApplicationKnockoutRequest.resumeSnapshot,
      screeningAnswers: knockoutAnswers,
    },
  });
  assert(
    knockoutCreate.status === 201,
    `knockout create failed: ${String(knockoutCreate.status)}`,
  );
  const knockoutApp = knockoutCreate.json as {
    id: string;
    status: string;
    currentStageId: string;
    screeningAnswers: unknown[];
  };
  assert(knockoutApp.status === "rejected", "expected rejected Application");
  assert(
    knockoutApp.currentStageId === firstStageId,
    "knockout Application must still receive initial Stage placement",
  );
  assert(
    knockoutApp.screeningAnswers.length === 2,
    "expected screening answers on knockout Application",
  );

  const knockoutDetail = await request(
    "GET",
    `/v1/applications/${knockoutApp.id}`,
    { token: adaToken },
  );
  assert(
    knockoutDetail.status === 200,
    `getApplication failed: ${String(knockoutDetail.status)}`,
  );
  const detail = knockoutDetail.json as {
    status: string;
    decisions: Array<{
      kind: string;
      justification: string;
      stageTransitionId: string | null;
      citedEvaluationIds: string[];
    }>;
    stageTransitions: unknown[];
  };
  assert(detail.status === "rejected", "detail status must stay rejected");
  assert(detail.stageTransitions.length === 0, "no Stage Transition on create");
  assert(detail.decisions.length === 1, "expected one Decision");
  const decision = detail.decisions[0];
  assert(decision !== undefined, "expected screening_knockout Decision");
  assert(decision.kind === "screening_knockout", "expected screening_knockout");
  assert(
    decision.justification === SCREENING_KNOCKOUT_JUSTIFICATION,
    "expected stable knockout justification",
  );
  assert(decision.stageTransitionId === null, "knockout has no Stage Transition");
  assert(
    decision.citedEvaluationIds.length === 0,
    "knockout cites no Evaluations",
  );

  step("s.5", "Uniqueness bloqueia segunda Application após knockout");
  const conflict = await request("POST", "/v1/applications", {
    token: adaToken,
    headers: { "idempotency-key": `demo-sa-app-conflict-${randomUUID()}` },
    body: {
      candidateId: knockoutCandidateId,
      jobId: openJob.id,
      resumeSnapshot: "Retry with better answers must still conflict.",
      screeningAnswers: [
        {
          questionId: freeText.id,
          text: "Retry text",
        },
        { questionId: choice.id, optionId: passingOption.id },
      ],
    },
  });
  assert(conflict.status === 409, "expected 409 on second create");
  assert(
    (conflict.json as ProblemBody).code === "application_conflict",
    "expected application_conflict after knockout",
  );

  console.info("demo:screening-answers passed");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
