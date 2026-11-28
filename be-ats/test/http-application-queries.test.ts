import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../src/adapters/memory/harness.js";
import { buildHttpServer } from "../src/adapters/http/server.js";
import { buildApplicationEtag } from "../src/adapters/http/application-etag.js";
import type { JobRepresentation } from "../src/application/contracts/commands.js";
import { completeStoredDraftJob } from "./support/complete-job.js";
import {
  screeningAnswerSnapshotsForQuestions,
  screeningAnswersForQuestions,
} from "./support/screening-answers.js";

describe("Application queries HTTP [ATS-HTTP-application-queries]", () => {
  const servers: Array<ReturnType<typeof buildHttpServer>> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(async (server) => server.close()));
  });

  it("lists and details Applications with filters, cursor and ETag", async () => {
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
    const candidateId = await createCandidate(server, token, "one@example.com");
    const screeningAnswers = screeningAnswersForQuestions(
      openJob.screeningQuestions,
    );
    const screeningAnswerSnapshots = screeningAnswerSnapshotsForQuestions(
      openJob.screeningQuestions,
    );
    const firstStage = openJob.hiringProcess.stages[0];
    if (firstStage === undefined) {
      throw new Error("expected first stage");
    }
    const createResponse = await server.inject({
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
        resumeSnapshot: "Resume text",
        screeningAnswers,
      },
    });
    expect(createResponse.statusCode).toBe(201);
    const applicationId = String(createResponse.headers["location"]).slice(
      "/v1/applications/".length,
    );

    const listed = await server.inject({
      method: "GET",
      url: `/v1/applications?jobId=${openJob.id}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(listed.statusCode).toBe(200);
    expect(listed.json()).toEqual({
      data: [
        {
          id: applicationId,
          candidateId,
          jobId: openJob.id,
          status: "active",
          currentStageId: firstStage.id,
          currentStageName: firstStage.name,
          candidateName: "Ada Candidate",
          candidateEmail: "one@example.com",
          jobTitle: openJob.title,
        },
      ],
      page: { nextCursor: null },
    });

    const detail = await server.inject({
      method: "GET",
      url: `/v1/applications/${applicationId}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(detail.statusCode).toBe(200);
    expect(detail.headers["etag"]).toBe(
      buildApplicationEtag({ applicationId, version: 1 }),
    );
    expect(detail.json()).toMatchObject({
      id: applicationId,
      candidateId,
      jobId: openJob.id,
      resumeSnapshot: "Resume text",
      status: "active",
      screeningAnswers: screeningAnswerSnapshots,
      version: 1,
      candidate: { id: candidateId },
      job: { id: openJob.id },
      stageTransitions: [],
      decisions: [],
      evaluations: [],
      interviews: [],
      notes: [],
    });
  });
});

function buildAuthenticatedServer(
  harness: ReturnType<typeof createMemoryAtsHarness>,
) {
  return buildHttpServer({
    readiness: { isReady: () => Promise.resolve(true) },
    application: harness.application,
    authenticate: (token) => harness.authenticate(token),
    findActorById: (id) => harness.findActorById(id),
    auditOperationExists: (operationId) =>
      harness.auditOperationExists(operationId),
  });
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
      title: "Engineer",
    },
  });
  const job = created.json<{
    id: string;
    version: number;
    hiringProcess: { stages: Array<{ id: string; name: string }> };
  }>();

  const rubric = await server.inject({
    method: "PUT",
    url: `/v1/jobs/${job.id}/evaluation-rubric`,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "idempotency-key": `key-${randomUUID()}`,
      "if-match": `"job:${job.id}:${String(job.version)}"`,
    },
    payload: {
      stages: job.hiringProcess.stages.map((stage) => ({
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
      "if-match": `"job:${withRubric.id}:${String(withRubric.version)}"`,
    },
    payload: {},
  });
  expect(opened.statusCode).toBe(200);

  return opened.json<JobRepresentation>();
}

async function createCandidate(
  server: ReturnType<typeof buildHttpServer>,
  token: string,
  email: string,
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
      name: "Ada Candidate",
      email,
    },
  });
  return response.json<{ id: string }>().id;
}
