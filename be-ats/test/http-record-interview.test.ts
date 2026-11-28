import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../src/adapters/memory/harness.js";
import { buildHttpServer } from "../src/adapters/http/server.js";
import { buildApplicationEtag } from "../src/adapters/http/application-etag.js";
import { buildJobEtag } from "../src/adapters/http/job-etag.js";
import { completeStoredDraftJob } from "./support/complete-job.js";
import { screeningAnswersForQuestions } from "./support/screening-answers.js";
import type { JobRepresentation } from "../src/application/contracts/commands.js";

describe("Record Interview HTTP [ATS-HTTP-003][ATS-PER-006]", () => {
  const servers: Array<ReturnType<typeof buildHttpServer>> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(async (server) => server.close()));
  });

  it("creates an Interview Record with If-Match, returns 201 Location and unchanged Application ETag", async () => {
    const harness = createMemoryAtsHarness({
      now: () => new Date("2026-07-18T17:00:00.000Z"),
    });
    const token = `token-${randomUUID()}`;
    await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token,
    });
    const interviewerToken = `token-${randomUUID()}`;
    const interviewer = await harness.provisionActor({
      type: "recruiter",
      displayName: "Grace Interviewer",
      active: true,
      token: interviewerToken,
    });
    const server = buildAuthenticatedServer(harness);
    servers.push(server);

    const prepared = await prepareApplication(harness, server, token);
    const etag = buildApplicationEtag({
      applicationId: prepared.applicationId,
      version: 1,
    });
    const occurredAt = "2026-07-18T15:00:00.000Z";

    const missingIfMatch = await server.inject({
      method: "POST",
      url: `/v1/applications/${prepared.applicationId}/interviews`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: {
        stageId: prepared.interviewStageId,
        summary: "Good conversation",
        occurredAt,
        participants: [{ name: "Ada Candidate", role: "candidate" }],
      },
    });
    expect(missingIfMatch.statusCode).toBe(428);
    expect(missingIfMatch.json()).toMatchObject({ code: "if_match_required" });

    const created = await server.inject({
      method: "POST",
      url: `/v1/applications/${prepared.applicationId}/interviews`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": etag,
      },
      payload: {
        stageId: prepared.interviewStageId,
        summary: "Covered system design",
        occurredAt,
        participants: [
          { name: "Ada Candidate", role: "candidate" },
          {
            name: "Grace Interviewer",
            role: "interviewer",
            actorId: interviewer.id,
          },
        ],
      },
    });

    expect(created.statusCode).toBe(201);
    const body = created.json<{ id: string }>();
    expect(body).toMatchObject({
      applicationId: prepared.applicationId,
      stageId: prepared.interviewStageId,
      summary: "Covered system design",
      occurredAt,
      recordedAt: "2026-07-18T17:00:00.000Z",
      participants: [
        { name: "Ada Candidate", role: "candidate", actorId: null },
        {
          name: "Grace Interviewer",
          role: "interviewer",
          actorId: interviewer.id,
        },
      ],
      application: {
        id: prepared.applicationId,
        version: 1,
        status: "active",
      },
    });
    expect(created.headers["location"]).toBe(
      `/v1/applications/${prepared.applicationId}/interviews/${body.id}`,
    );
    expect(created.headers["etag"]).toBe(etag);
    expect(created.headers["operation-id"]).toBeTruthy();

    const foreignStage = await server.inject({
      method: "POST",
      url: `/v1/applications/${prepared.applicationId}/interviews`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": etag,
      },
      payload: {
        stageId: "99999999-9999-4999-8999-999999999999",
        summary: "Foreign stage",
        occurredAt,
        participants: [{ name: "Ada Candidate", role: "candidate" }],
      },
    });
    expect(foreignStage.statusCode).toBe(409);
    expect(foreignStage.json()).toMatchObject({
      code: "stage_not_in_process",
    });

    const future = await server.inject({
      method: "POST",
      url: `/v1/applications/${prepared.applicationId}/interviews`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": etag,
      },
      payload: {
        stageId: prepared.interviewStageId,
        summary: "Future",
        occurredAt: "2026-07-18T18:00:00.000Z",
        participants: [{ name: "Ada Candidate", role: "candidate" }],
      },
    });
    expect(future.statusCode).toBe(409);
    expect(future.json()).toMatchObject({ code: "future_occurred_at" });

    const unknownActor = await server.inject({
      method: "POST",
      url: `/v1/applications/${prepared.applicationId}/interviews`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": etag,
      },
      payload: {
        stageId: prepared.interviewStageId,
        summary: "Unknown actor",
        occurredAt,
        participants: [
          {
            name: "Ghost",
            role: "interviewer",
            actorId: "99999999-9999-4999-8999-999999999999",
          },
        ],
      },
    });
    expect(unknownActor.statusCode).toBe(409);
    expect(unknownActor.json()).toMatchObject({
      code: "unknown_participant_actor",
    });

    const stale = await server.inject({
      method: "POST",
      url: `/v1/applications/${prepared.applicationId}/interviews`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildApplicationEtag({
          applicationId: prepared.applicationId,
          version: 99,
        }),
      },
      payload: {
        stageId: prepared.interviewStageId,
        summary: "Stale",
        occurredAt,
        participants: [{ name: "Ada Candidate", role: "candidate" }],
      },
    });
    expect(stale.statusCode).toBe(412);
    expect(stale.json()).toMatchObject({ code: "version_conflict" });
  });
});

function buildAuthenticatedServer(
  harness: ReturnType<typeof createMemoryAtsHarness>,
) {
  return buildHttpServer({
    application: harness.application,
    authenticate: (token) => harness.authenticate(token),
    findActorById: (id) => harness.findActorById(id),
    auditOperationExists: (operationId) =>
      harness.auditOperationExists(operationId),
    readiness: { isReady: () => Promise.resolve(true) },
  });
}

async function prepareApplication(
  harness: ReturnType<typeof createMemoryAtsHarness>,
  server: ReturnType<typeof buildHttpServer>,
  token: string,
): Promise<{
  applicationId: string;
  interviewStageId: string;
}> {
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
  const interview = stages[1];
  if (interview === undefined) {
    throw new Error("expected interview stage");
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

  return {
    applicationId: created.json<{ id: string }>().id,
    interviewStageId: interview.id,
  };
}
