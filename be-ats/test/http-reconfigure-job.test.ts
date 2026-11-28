import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../src/adapters/memory/harness.js";
import { buildHttpServer } from "../src/adapters/http/server.js";
import { buildJobEtag } from "../src/adapters/http/job-etag.js";
import type { JobRepresentation } from "../src/application/contracts/commands.js";

describe("Job process and rubric HTTP [ATS-HTTP-reconfigure]", () => {
  const servers: Array<ReturnType<typeof buildHttpServer>> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(async (server) => server.close()));
  });

  it("reconfigures Hiring Process and Evaluation Rubric with If-Match and returns ordered detail", async () => {
    const harness = createMemoryAtsHarness({
      createId: sequentialIds([
        "11111111-1111-4111-8111-111111111111",
        "22222222-2222-4222-8222-222222222222",
        "33333333-3333-4333-8333-333333333333",
        "44444444-4444-4444-8444-444444444444",
        "55555555-5555-4555-8555-555555555555",
        "66666666-6666-4666-8666-666666666666",
        "77777777-7777-4777-8777-777777777777",
        "88888888-8888-4888-8888-888888888888",
        "99999999-9999-4999-8999-999999999999",
      ]),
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

    const created = await server.inject({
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
    expect(created.statusCode).toBe(201);
    const job = created.json<JobRepresentation>();
    const screeningId = job.hiringProcess.stages[0]?.id;
    const interviewId = job.hiringProcess.stages[1]?.id;
    if (screeningId === undefined || interviewId === undefined) {
      throw new Error("expected default Stages");
    }

    const processResponse = await server.inject({
      method: "PUT",
      url: `/v1/jobs/${job.id}/hiring-process`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildJobEtag({ jobId: job.id, version: 1 }),
      },
      payload: {
        stages: [
          { id: interviewId, name: "Deep Interview" },
          { id: screeningId, name: "Phone Screen" },
        ],
      },
    });

    expect(processResponse.statusCode).toBe(200);
    expect(processResponse.headers.etag).toBe(
      buildJobEtag({ jobId: job.id, version: 2 }),
    );
    expect(processResponse.json<JobRepresentation>().hiringProcess.stages).toEqual([
      { id: interviewId, name: "Deep Interview", position: 0 },
      { id: screeningId, name: "Phone Screen", position: 1 },
    ]);

    const rubricResponse = await server.inject({
      method: "PUT",
      url: `/v1/jobs/${job.id}/evaluation-rubric`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildJobEtag({ jobId: job.id, version: 2 }),
      },
      payload: {
        stages: [
          {
            stageId: screeningId,
            criteria: [
              {
                name: "Communication",
                description: "Writes clearly.",
              },
            ],
          },
          {
            stageId: interviewId,
            criteria: [
              {
                name: "Design",
                description: "Explains trade-offs.",
              },
            ],
          },
        ],
      },
    });

    expect(rubricResponse.statusCode).toBe(200);
    expect(
      rubricResponse.json<JobRepresentation>().evaluationRubric.stages,
    ).toEqual([
      {
        stageId: interviewId,
        criteria: [
          {
            id: "88888888-8888-4888-8888-888888888888",
            name: "Design",
            description: "Explains trade-offs.",
            position: 0,
          },
        ],
      },
      {
        stageId: screeningId,
        criteria: [
          {
            id: "77777777-7777-4777-8777-777777777777",
            name: "Communication",
            description: "Writes clearly.",
            position: 0,
          },
        ],
      },
    ]);

    const detail = await server.inject({
      method: "GET",
      url: `/v1/jobs/${job.id}`,
      headers: {
        authorization: `Bearer ${token}`,
      },
    });

    expect(detail.statusCode).toBe(200);
    expect(detail.headers.etag).toBe(
      buildJobEtag({ jobId: job.id, version: 3 }),
    );
    const detailBody = detail.json<JobRepresentation>();
    expect(
      detailBody.hiringProcess.stages.map((stage) => stage.name),
    ).toEqual(["Deep Interview", "Phone Screen"]);
    expect(
      detailBody.evaluationRubric.stages.map((stage) => stage.stageId),
    ).toEqual([interviewId, screeningId]);
  });

  it("requires If-Match and rejects stale versions", async () => {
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

    const created = await server.inject({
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
    const job = created.json<JobRepresentation>();

    const missing = await server.inject({
      method: "PUT",
      url: `/v1/jobs/${job.id}/hiring-process`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: {
        stages: [{ name: "Only" }],
      },
    });
    expect(missing.statusCode).toBe(428);
    expect(missing.json()).toMatchObject({
      status: 428,
      code: "if_match_required",
    });

    const stale = await server.inject({
      method: "PUT",
      url: `/v1/jobs/${job.id}/hiring-process`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildJobEtag({ jobId: job.id, version: 99 }),
      },
      payload: {
        stages: [{ name: "Only" }],
      },
    });
    expect(stale.statusCode).toBe(412);
    expect(stale.json()).toMatchObject({
      status: 412,
      code: "version_conflict",
    });
  });
});

function sequentialIds(ids: string[]): () => string {
  let next = 0;
  return () => {
    const id = ids[next];
    if (id === undefined) {
      throw new Error("exhausted deterministic ids");
    }
    next += 1;
    return id;
  };
}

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
