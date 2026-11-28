import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../src/adapters/memory/harness.js";
import { buildHttpServer } from "../src/adapters/http/server.js";
import { buildApplicationEtag } from "../src/adapters/http/application-etag.js";
import type { JobRepresentation } from "../src/application/contracts/commands.js";
import { completeStoredDraftJob } from "./support/complete-job.js";
import { screeningAnswersForQuestions } from "./support/screening-answers.js";

describe("Applications HTTP [ATS-HTTP-applications]", () => {
  const servers: Array<ReturnType<typeof buildHttpServer>> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(async (server) => server.close()));
  });

  it("creates an Application with Location, ETag and idempotent replay", async () => {
    const harness = createMemoryAtsHarness({
      now: () => new Date("2026-07-18T13:00:00.000Z"),
    });
    const token = `token-${randomUUID()}`;
    await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token,
    });
    const server = buildAuthenticatedServer(harness);
    servers.push(server);

    const openJob = await createOpenJobWithRubric(harness, server, token);
    const candidateId = await createCandidate(server, token);
    const screeningAnswers = screeningAnswersForQuestions(
      openJob.screeningQuestions,
    );

    const idempotencyKey = `key-${randomUUID()}`;
    const createPayload = {
      candidateId,
      jobId: openJob.id,
      resumeSnapshot: "Ada's resume text",
      screeningAnswers,
    };
    const createResponse = await server.inject({
      method: "POST",
      url: "/v1/applications",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": idempotencyKey,
      },
      payload: createPayload,
    });

    expect(createResponse.statusCode).toBe(201);
    expect(createResponse.json()).toMatchObject({
      candidateId,
      jobId: openJob.id,
      resumeSnapshot: "Ada's resume text",
      status: "active",
      screeningAnswers,
      version: 1,
    });

    const location = createResponse.headers["location"];
    expect(location).toMatch(
      /^\/v1\/applications\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    const applicationId = String(location).slice("/v1/applications/".length);
    expect(createResponse.headers["etag"]).toBe(
      buildApplicationEtag({
        applicationId,
        version: 1,
      }),
    );
    expect(createResponse.headers["operation-id"]).toBeTruthy();

    const replay = await server.inject({
      method: "POST",
      url: "/v1/applications",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": idempotencyKey,
      },
      payload: createPayload,
    });
    expect(replay.statusCode).toBe(201);
    expect(replay.json()).toEqual(createResponse.json());
    expect(replay.headers["operation-id"]).toBe(
      createResponse.headers["operation-id"],
    );

    const malformedCandidateId = await createCandidate(server, token);
    const malformed = await server.inject({
      method: "POST",
      url: "/v1/applications",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: {
        candidateId: malformedCandidateId,
        jobId: openJob.id,
        resumeSnapshot: "resume",
        screeningAnswers: [],
      },
    });
    expect(malformed.statusCode).toBe(400);

    const closedJob = await createOpenJobWithRubric(harness, server, token);
    await server.inject({
      method: "POST",
      url: `/v1/jobs/${closedJob.id}/close`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": await jobEtag(server, token, closedJob.id),
      },
      payload: {},
    });

    const rejected = await server.inject({
      method: "POST",
      url: "/v1/applications",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: {
        candidateId,
        jobId: closedJob.id,
        resumeSnapshot: "resume",
        screeningAnswers: screeningAnswersForQuestions(
          closedJob.screeningQuestions,
        ),
      },
    });
    expect(rejected.statusCode).toBe(409);
    expect(rejected.json()).toMatchObject({ code: "job_not_open" });
  });
});

async function createCandidate(
  server: ReturnType<typeof buildHttpServer>,
  token: string,
): Promise<string> {
  const response = await server.inject({
    method: "POST",
    url: "/v1/candidates",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "idempotency-key": `key-${randomUUID()}`,
    },
    payload: {
      name: "Ada Lovelace",
      email: `ada-${randomUUID()}@example.com`,
    },
  });
  expect(response.statusCode).toBe(201);
  const location = response.headers["location"];
  expect(location).toMatch(/^\/v1\/candidates\//);
  return String(location).slice("/v1/candidates/".length);
}

async function createOpenJobWithRubric(
  harness: ReturnType<typeof createMemoryAtsHarness>,
  server: ReturnType<typeof buildHttpServer>,
  token: string,
): Promise<JobRepresentation> {
  const created = await server.inject({
    method: "POST",
    url: "/v1/jobs",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "idempotency-key": `key-${randomUUID()}`,
    },
    payload: {
      title: "Backend Engineer",
    },
  });
  expect(created.statusCode).toBe(201);
  const location = created.headers["location"];
  expect(location).toMatch(/^\/v1\/jobs\//);
  const jobId = String(location).slice("/v1/jobs/".length);
  const stages = readJobStages(created.json());

  const rubric = await server.inject({
    method: "PUT",
    url: `/v1/jobs/${jobId}/evaluation-rubric`,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "idempotency-key": `key-${randomUUID()}`,
      "if-match": String(created.headers["etag"]),
    },
    payload: {
      stages: stages.map((stage) => ({
        stageId: stage.id,
        criteria: [
          {
            name: `Criterion for ${stage.name}`,
            description: `Evaluate ${stage.name}`,
          },
        ],
      })),
    },
  });
  expect(rubric.statusCode).toBe(200);

  await completeStoredDraftJob({
    transactions: harness.transactions,
    jobId,
  });

  const opened = await server.inject({
    method: "POST",
    url: `/v1/jobs/${jobId}/open`,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "idempotency-key": `key-${randomUUID()}`,
      "if-match": String(rubric.headers["etag"]),
    },
    payload: {},
  });
  expect(opened.statusCode).toBe(200);
  return opened.json<JobRepresentation>();
}

async function jobEtag(
  server: ReturnType<typeof buildHttpServer>,
  token: string,
  jobId: string,
): Promise<string> {
  const detail = await server.inject({
    method: "GET",
    url: `/v1/jobs/${jobId}`,
    headers: { authorization: `Bearer ${token}` },
  });
  expect(detail.statusCode).toBe(200);
  return String(detail.headers["etag"]);
}

function readJobStages(
  value: unknown,
): Array<{ id: string; name: string }> {
  if (typeof value !== "object" || value === null) {
    throw new Error("expected job representation");
  }
  if (!("hiringProcess" in value)) {
    throw new Error("expected job representation");
  }

  const hiringProcess: unknown = value.hiringProcess;
  if (typeof hiringProcess !== "object" || hiringProcess === null) {
    throw new Error("expected hiring process");
  }
  if (!("stages" in hiringProcess)) {
    throw new Error("expected hiring process stages");
  }

  const stagesValue: unknown = hiringProcess.stages;
  if (!Array.isArray(stagesValue) || stagesValue.length === 0) {
    throw new Error("expected hiring process stages");
  }

  const stages: unknown[] = stagesValue;
  return stages.map((stage) => {
    if (typeof stage !== "object" || stage === null) {
      throw new Error("expected stage");
    }
    if (!("id" in stage) || !("name" in stage)) {
      throw new Error("expected stage id and name");
    }
    const id: unknown = stage.id;
    const name: unknown = stage.name;
    if (typeof id !== "string" || typeof name !== "string") {
      throw new Error("expected stage id and name strings");
    }
    return { id, name };
  });
}

function buildAuthenticatedServer(
  harness: ReturnType<typeof createMemoryAtsHarness>,
) {
  return buildHttpServer({
    authenticate: (token) => harness.authenticate(token),
    findActorById: (id) => harness.findActorById(id),
    auditOperationExists: (operationId) =>
      harness.auditOperationExists(operationId),
    application: harness.application,
    readiness: { isReady: () => Promise.resolve(true) },
  });
}
