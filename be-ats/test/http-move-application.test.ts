import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../src/adapters/memory/harness.js";
import { buildHttpServer } from "../src/adapters/http/server.js";
import { buildApplicationEtag } from "../src/adapters/http/application-etag.js";
import { buildJobEtag } from "../src/adapters/http/job-etag.js";
import { completeStoredDraftJob } from "./support/complete-job.js";
import { screeningAnswersForQuestions } from "./support/screening-answers.js";
import type { JobRepresentation } from "../src/application/contracts/commands.js";

describe("Move Application HTTP [ATS-HTTP-moveApplication]", () => {
  const servers: Array<ReturnType<typeof buildHttpServer>> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(async (server) => server.close()));
  });

  it("moves with If-Match, returns transition, decision, and new ETag", async () => {
    const harness = createMemoryAtsHarness({
      now: () => new Date("2026-07-18T15:00:00.000Z"),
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
      url: `/v1/applications/${prepared.applicationId}/move`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: {
        stageId: prepared.interviewStageId,
        justification: "Ready",
      },
    });
    expect(missingIfMatch.statusCode).toBe(428);
    expect(missingIfMatch.json()).toMatchObject({ code: "if_match_required" });

    const moved = await server.inject({
      method: "POST",
      url: `/v1/applications/${prepared.applicationId}/move`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": etag,
      },
      payload: {
        stageId: prepared.interviewStageId,
        justification: "Ready for interview",
      },
    });

    expect(moved.statusCode).toBe(200);
    expect(moved.json()).toMatchObject({
      application: {
        id: prepared.applicationId,
        currentStageId: prepared.interviewStageId,
        version: 2,
      },
      stageTransition: {
        applicationId: prepared.applicationId,
        fromStageId: prepared.screeningStageId,
        toStageId: prepared.interviewStageId,
      },
      decision: {
        kind: "stage_move",
        justification: "Ready for interview",
      },
    });
    expect(moved.headers["etag"]).toBe(
      buildApplicationEtag({
        applicationId: prepared.applicationId,
        version: 2,
      }),
    );

    const stale = await server.inject({
      method: "POST",
      url: `/v1/applications/${prepared.applicationId}/move`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": etag,
      },
      payload: {
        stageId: prepared.offerStageId,
        justification: "Stale move",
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
  screeningStageId: string;
  interviewStageId: string;
  offerStageId: string;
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
  const screening = stages[0];
  const interview = stages[1];
  const offer = stages[2];
  if (
    screening === undefined ||
    interview === undefined ||
    offer === undefined
  ) {
    throw new Error("expected stages");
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
  const candidateId = candidate.json<{ id: string }>().id;

  const created = await server.inject({
    method: "POST",
    url: "/v1/applications",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "idempotency-key": `key-${randomUUID()}`,
    },
    payload: {
      candidateId,
      jobId: openJob.id,
      resumeSnapshot: "Ada resume",
      screeningAnswers: screeningAnswersForQuestions(openJob.screeningQuestions),
    },
  });
  expect(created.statusCode).toBe(201);
  const location = created.headers["location"];
  if (typeof location !== "string") {
    throw new Error("expected Location");
  }

  return {
    applicationId: location.slice("/v1/applications/".length),
    screeningStageId: screening.id,
    interviewStageId: interview.id,
    offerStageId: offer.id,
  };
}
