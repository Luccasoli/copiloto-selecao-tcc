import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../src/adapters/memory/harness.js";
import { buildHttpServer } from "../src/adapters/http/server.js";
import { buildApplicationEtag } from "../src/adapters/http/application-etag.js";
import { buildJobEtag } from "../src/adapters/http/job-etag.js";
import { completeStoredDraftJob } from "./support/complete-job.js";
import { screeningAnswersForQuestions } from "./support/screening-answers.js";
import type { JobRepresentation } from "../src/application/contracts/commands.js";

describe("Application status HTTP [ATS-HTTP-applicationStatus]", () => {
  const servers: Array<ReturnType<typeof buildHttpServer>> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(async (server) => server.close()));
  });

  it("hires with If-Match, returns decision and new ETag, and rejects stale/missing precondition", async () => {
    const harness = createMemoryAtsHarness({
      now: () => new Date("2026-07-18T16:00:00.000Z"),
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

    const prepared = await prepareApplication(harness, server, token);
    const etag = buildApplicationEtag({
      applicationId: prepared.applicationId,
      version: 1,
    });

    const missingIfMatch = await server.inject({
      method: "POST",
      url: `/v1/applications/${prepared.applicationId}/hire`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: { justification: "Strong hire" },
    });
    expect(missingIfMatch.statusCode).toBe(428);
    expect(missingIfMatch.json()).toMatchObject({ code: "if_match_required" });

    const hired = await server.inject({
      method: "POST",
      url: `/v1/applications/${prepared.applicationId}/hire`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": etag,
      },
      payload: { justification: "Strong hire" },
    });

    expect(hired.statusCode).toBe(200);
    expect(hired.json()).toMatchObject({
      application: {
        id: prepared.applicationId,
        status: "hired",
        version: 2,
      },
      decision: {
        kind: "hire",
        justification: "Strong hire",
        stageTransitionId: null,
      },
    });
    expect(hired.headers["etag"]).toBe(
      buildApplicationEtag({
        applicationId: prepared.applicationId,
        version: 2,
      }),
    );

    const stale = await server.inject({
      method: "POST",
      url: `/v1/applications/${prepared.applicationId}/hire`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": etag,
      },
      payload: { justification: "Again" },
    });
    expect(stale.statusCode).toBe(412);
    expect(stale.json()).toMatchObject({ code: "version_conflict" });
  });

  it("rejects, withdraws without justification, and reopens terminal Applications", async () => {
    const harness = createMemoryAtsHarness();
    const token = `token-${randomUUID()}`;
    await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token,
    });
    const server = buildAuthenticatedServer(harness);
    servers.push(server);

    const prepared = await prepareApplication(harness, server, token);

    const rejected = await server.inject({
      method: "POST",
      url: `/v1/applications/${prepared.applicationId}/reject`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildApplicationEtag({
          applicationId: prepared.applicationId,
          version: 1,
        }),
      },
      payload: { justification: "Not a fit" },
    });
    expect(rejected.statusCode).toBe(200);
    expect(rejected.json()).toMatchObject({
      application: { status: "rejected", version: 2 },
      decision: { kind: "reject" },
    });

    const reopened = await server.inject({
      method: "POST",
      url: `/v1/applications/${prepared.applicationId}/reopen`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildApplicationEtag({
          applicationId: prepared.applicationId,
          version: 2,
        }),
      },
      payload: { justification: "Reconsider" },
    });
    expect(reopened.statusCode).toBe(200);
    expect(reopened.json()).toMatchObject({
      application: {
        status: "active",
        currentStageId: prepared.screeningStageId,
        version: 3,
      },
      decision: { kind: "reopen" },
    });

    const withdrawn = await server.inject({
      method: "POST",
      url: `/v1/applications/${prepared.applicationId}/withdraw`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildApplicationEtag({
          applicationId: prepared.applicationId,
          version: 3,
        }),
      },
      payload: {},
    });
    expect(withdrawn.statusCode).toBe(200);
    expect(withdrawn.json()).toMatchObject({
      application: { status: "withdrawn", version: 4 },
      decision: { kind: "withdraw", justification: "" },
    });
  });
});

function buildAuthenticatedServer(
  harness: ReturnType<typeof createMemoryAtsHarness>,
) {
  return buildHttpServer({
    application: harness.application,
    authenticate: (token) => harness.authenticate(token),
    findActorById: (id) => harness.findActorById(id),
    auditOperationExists: () => Promise.resolve(false),
    readiness: { isReady: () => Promise.resolve(true) },
  });
}

async function prepareApplication(
  harness: ReturnType<typeof createMemoryAtsHarness>,
  server: ReturnType<typeof buildHttpServer>,
  token: string,
): Promise<{ applicationId: string; screeningStageId: string }> {
  const createdJob = await server.inject({
    method: "POST",
    url: "/v1/jobs",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "idempotency-key": `key-${randomUUID()}`,
    },
    payload: {
      title: "Staff Engineer",
    },
  });
  expect(createdJob.statusCode).toBe(201);
  const job = createdJob.json<{
    id: string;
    version: number;
    hiringProcess: {
      stages: Array<{ id: string; name: string; position: number }>;
    };
  }>();
  const stages = [...job.hiringProcess.stages].sort(
    (left, right) => left.position - right.position,
  );
  const screening = stages[0];
  if (screening === undefined) {
    throw new Error("expected screening");
  }

  const rubric = await server.inject({
    method: "PUT",
    url: `/v1/jobs/${job.id}/evaluation-rubric`,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "idempotency-key": `key-${randomUUID()}`,
      "if-match": buildJobEtag({ jobId: job.id, version: job.version }),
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
  const withRubric = rubric.json<{ id: string; version: number }>();

  await completeStoredDraftJob({
    transactions: harness.transactions,
    jobId: withRubric.id,
  });

  const opened = await server.inject({
    method: "POST",
    url: `/v1/jobs/${withRubric.id}/open`,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "idempotency-key": `key-${randomUUID()}`,
      "if-match": buildJobEtag({
        jobId: withRubric.id,
        version: withRubric.version,
      }),
    },
    payload: {},
  });
  expect(opened.statusCode).toBe(200);
  const openJob = opened.json<JobRepresentation>();

  const candidate = await server.inject({
    method: "POST",
    url: "/v1/candidates",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "idempotency-key": `key-${randomUUID()}`,
    },
    payload: {
      name: "Ada Candidate",
      email: `ada-${randomUUID()}@example.com`,
    },
  });
  expect(candidate.statusCode).toBe(201);
  const candidateBody = candidate.json<{ id: string }>();

  const created = await server.inject({
    method: "POST",
    url: "/v1/applications",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "idempotency-key": `key-${randomUUID()}`,
    },
    payload: {
      candidateId: candidateBody.id,
      jobId: openJob.id,
      resumeSnapshot: "Ada resume",
      screeningAnswers: screeningAnswersForQuestions(openJob.screeningQuestions),
    },
  });
  expect(created.statusCode).toBe(201);
  const application = created.json<{ id: string }>();

  return {
    applicationId: application.id,
    screeningStageId: screening.id,
  };
}
