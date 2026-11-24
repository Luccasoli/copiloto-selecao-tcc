/**
 * Feature validation walkthrough for Job Template + materialization/duplication.
 * Not part of the história operacional onboarding demo (ADR 0003 / npm run demo).
 * Pattern for support features: npm run demo:<feature> against a seeded API.
 */
import { randomUUID } from "node:crypto";

import { OPENAPI_EXAMPLES } from "../src/adapters/http/openapi-examples.js";
import { SEED_RECRUITER_ADA } from "../src/demo/seed-constants.js";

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

async function putJobSections(
  jobId: string,
  startEtag: string,
): Promise<string> {
  let etag = startEtag;
  for (const section of JOB_SECTION_UPDATES) {
    const updated = await request("PUT", `/v1/jobs/${jobId}/${section.path}`, {
      token: adaToken,
      headers: {
        "idempotency-key": `demo-jt-job-${section.path}-${randomUUID()}`,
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
  return etag;
}

async function main(): Promise<void> {
  console.info("Waiting for backend readiness...");
  await waitForReady();
  console.info("Job Template feature walkthrough (demo:job-templates)");

  step("t.1", "Ada cria um Job draft e preenche as Job Sections");
  const createJob = await request("POST", "/v1/jobs", {
    token: adaToken,
    headers: {
      "idempotency-key": `demo-jt-create-job-${randomUUID()}`,
      "correlation-id": randomUUID(),
    },
    body: { title: "Staff Engineer" },
  });
  assert(createJob.status === 201, `createJob failed: ${String(createJob.status)}`);
  const sourceJob = createJob.json as {
    id: string;
    status: string;
    title: string;
    hiringProcess: { stages: StageRef[] };
  };
  assert(sourceJob.status === "draft", "expected draft source Job");
  await putJobSections(
    sourceJob.id,
    requireEtag(createJob.headers, "createJob"),
  );

  step("t.2", "Ada captura o Job como Job Template (createJobTemplateFromJob)");
  const fromJob = await request("POST", "/v1/job-templates/from-job", {
    token: adaToken,
    headers: {
      "idempotency-key": `demo-jt-from-job-${randomUUID()}`,
    },
    body: {
      jobId: sourceJob.id,
      name: "Staff Engineer Blueprint",
    },
  });
  assert(
    fromJob.status === 201,
    `createJobTemplateFromJob failed: ${String(fromJob.status)}`,
  );
  const template = fromJob.json as {
    id: string;
    name: string;
    title: string | null;
    hiringManagerName: string | null;
    targetHireDate: string | null;
    hiringProcess: { stages: StageRef[] };
  };
  assert(template.name === "Staff Engineer Blueprint", "expected catalog name");
  assert(template.title === null, "template must not copy Job title");
  assert(
    template.hiringManagerName === null,
    "template must not copy hiring manager",
  );
  assert(
    template.targetHireDate === null,
    "template must not copy target hire date",
  );
  assert(
    !("status" in (fromJob.json as object)),
    "Job Template must not expose Job Status",
  );
  let templateEtag = requireEtag(fromJob.headers, "createJobTemplateFromJob");

  step("t.3", "Ada ajusta o template (Basics + Hiring Process)");
  const basics = await request("PUT", `/v1/job-templates/${template.id}/basics`, {
    token: adaToken,
    headers: {
      "idempotency-key": `demo-jt-basics-${randomUUID()}`,
      "if-match": templateEtag,
    },
    body: {
      ...OPENAPI_EXAMPLES.updateJobTemplateBasicsRequest,
      title: "Principal Engineer",
      seniority: "principal",
    },
  });
  assert(basics.status === 200, `template basics failed: ${String(basics.status)}`);
  templateEtag = requireEtag(basics.headers, "template basics");

  const hiringProcess = await request(
    "PUT",
    `/v1/job-templates/${template.id}/hiring-process`,
    {
      token: adaToken,
      headers: {
        "idempotency-key": `demo-jt-hp-${randomUUID()}`,
        "if-match": templateEtag,
      },
      body: OPENAPI_EXAMPLES.reconfigureJobTemplateHiringProcessRequest,
    },
  );
  assert(
    hiringProcess.status === 200,
    `template hiring-process failed: ${String(hiringProcess.status)}`,
  );
  templateEtag = requireEtag(hiringProcess.headers, "template hiring-process");
  const templateStages = (
    hiringProcess.json as { hiringProcess: { stages: StageRef[] } }
  ).hiringProcess.stages;
  assert(templateStages.length === 3, "expected three template stages");
  const screening = templateStages[0];
  assert(screening, "expected Screening stage on template");

  const rubric = await request(
    "PUT",
    `/v1/job-templates/${template.id}/evaluation-rubric`,
    {
      token: adaToken,
      headers: {
        "idempotency-key": `demo-jt-rubric-${randomUUID()}`,
        "if-match": templateEtag,
      },
      body: {
        stages: [
          {
            stageId: screening.id,
            criteria: [
              {
                name: "Communication",
                description: "Clear written and verbal communication.",
              },
            ],
          },
        ],
      },
    },
  );
  assert(
    rubric.status === 200,
    `template evaluation-rubric failed: ${String(rubric.status)}`,
  );

  step("t.4", "Ada lista e lê o Job Template");
  const listed = await request("GET", "/v1/job-templates", {
    token: adaToken,
  });
  assert(listed.status === 200, `listJobTemplates failed: ${String(listed.status)}`);
  const page = listed.json as {
    data: Array<{ id: string; name: string }>;
  };
  assert(
    page.data.some((row) => row.id === template.id),
    "expected template in list",
  );

  const got = await request("GET", `/v1/job-templates/${template.id}`, {
    token: adaToken,
  });
  assert(got.status === 200, `getJobTemplate failed: ${String(got.status)}`);
  assert(
    (got.json as { name: string }).name === "Staff Engineer Blueprint",
    "getJobTemplate name mismatch",
  );

  step("t.5", "Ada materializa um draft via createJobFromTemplate");
  const fromTemplate = await request("POST", "/v1/jobs/from-template", {
    token: adaToken,
    headers: {
      "idempotency-key": `demo-jt-from-template-${randomUUID()}`,
    },
    body: {
      templateId: template.id,
      title: "Staff Engineer — Squad A",
    },
  });
  assert(
    fromTemplate.status === 201,
    `createJobFromTemplate failed: ${String(fromTemplate.status)}`,
  );
  const materialized = fromTemplate.json as {
    id: string;
    title: string;
    status: string;
    sourcedFromTemplateId: string | null;
    sourcedFromJobId: string | null;
    hiringManagerName: string | null;
    targetHireDate: string | null;
  };
  assert(materialized.status === "draft", "materialized Job must be draft");
  assert(
    materialized.title === "Staff Engineer — Squad A",
    "materialized title must come from the command",
  );
  assert(
    materialized.sourcedFromTemplateId === template.id,
    "expected sourcedFromTemplateId",
  );
  assert(
    materialized.sourcedFromJobId === null,
    "from-template must not set sourcedFromJobId",
  );
  assert(
    materialized.hiringManagerName === null,
    "materialize must clear hiring manager",
  );
  assert(
    materialized.targetHireDate === null,
    "materialize must clear target hire date",
  );
  const materializedEtag = requireEtag(
    fromTemplate.headers,
    "createJobFromTemplate",
  );

  step("t.6", "Open no Job materializado incompleto ainda falha");
  const openIncomplete = await request(
    "POST",
    `/v1/jobs/${materialized.id}/open`,
    {
      token: adaToken,
      headers: {
        "idempotency-key": `demo-jt-open-incomplete-${randomUUID()}`,
        "if-match": materializedEtag,
      },
      body: {},
    },
  );
  assert(openIncomplete.status === 409, "expected 409 on incomplete open");
  assert(
    (openIncomplete.json as ProblemBody).code === "job_incomplete",
    "expected job_incomplete",
  );

  step("t.7", "Ada duplica o Job fonte (duplicateJob)");
  const duplicated = await request(
    "POST",
    `/v1/jobs/${sourceJob.id}/duplicate`,
    {
      token: adaToken,
      headers: {
        "idempotency-key": `demo-jt-duplicate-${randomUUID()}`,
      },
      body: { title: "Staff Engineer — Copy" },
    },
  );
  assert(
    duplicated.status === 201,
    `duplicateJob failed: ${String(duplicated.status)}`,
  );
  const copy = duplicated.json as {
    id: string;
    title: string;
    status: string;
    sourcedFromJobId: string | null;
    sourcedFromTemplateId: string | null;
  };
  assert(copy.status === "draft", "duplicate must be draft");
  assert(copy.title === "Staff Engineer — Copy", "duplicate title mismatch");
  assert(copy.sourcedFromJobId === sourceJob.id, "expected sourcedFromJobId");
  assert(
    copy.sourcedFromTemplateId === null,
    "duplicate must not set sourcedFromTemplateId",
  );
  assert(copy.id !== sourceJob.id, "duplicate must mint a new Job id");
  assert(copy.id !== materialized.id, "duplicate must differ from from-template");

  step("t.8", "Ada cria um template vazio e materializa dele");
  const blank = await request("POST", "/v1/job-templates", {
    token: adaToken,
    headers: {
      "idempotency-key": `demo-jt-blank-${randomUUID()}`,
    },
    body: { name: "Blank Catalog Item" },
  });
  assert(
    blank.status === 201,
    `createJobTemplate failed: ${String(blank.status)}`,
  );
  const blankTemplate = blank.json as { id: string; name: string };
  assert(blankTemplate.name === "Blank Catalog Item", "blank name mismatch");

  const fromBlank = await request("POST", "/v1/jobs/from-template", {
    token: adaToken,
    headers: {
      "idempotency-key": `demo-jt-from-blank-${randomUUID()}`,
    },
    body: {
      templateId: blankTemplate.id,
      title: "Opening from blank template",
    },
  });
  assert(
    fromBlank.status === 201,
    `createJobFromTemplate (blank) failed: ${String(fromBlank.status)}`,
  );
  assert(
    (fromBlank.json as { status: string; sourcedFromTemplateId: string | null })
      .status === "draft",
    "blank materialize must be draft",
  );
  assert(
    (fromBlank.json as { sourcedFromTemplateId: string | null })
      .sourcedFromTemplateId === blankTemplate.id,
    "blank materialize provenance",
  );

  console.info("demo:job-templates passed");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
