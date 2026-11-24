import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../src/adapters/memory/harness.js";
import { buildHttpServer } from "../src/adapters/http/server.js";
import { buildJobEtag } from "../src/adapters/http/job-etag.js";
import type { JobRepresentation } from "../src/application/contracts/commands.js";
import { completeStoredDraftJob } from "./support/complete-job.js";

describe("Job lifecycle and list HTTP [ATS-HTTP-jobLifecycle]", () => {
  const servers: Array<ReturnType<typeof buildHttpServer>> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(async (server) => server.close()));
  });

  it("patches details, transitions status with If-Match, and lists with filters", async () => {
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

    const missingIfMatch = await server.inject({
      method: "PATCH",
      url: `/v1/jobs/${job.id}`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: { title: "Principal Engineer" },
    });
    expect(missingIfMatch.statusCode).toBe(428);
    expect(missingIfMatch.json()).toMatchObject({
      code: "if_match_required",
    });

    const patched = await server.inject({
      method: "PATCH",
      url: `/v1/jobs/${job.id}`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildJobEtag({ jobId: job.id, version: 1 }),
      },
      payload: { title: "Principal Engineer" },
    });
    expect(patched.statusCode).toBe(200);
    expect(patched.headers.etag).toBe(
      buildJobEtag({ jobId: job.id, version: 2 }),
    );
    expect(patched.json<JobRepresentation>()).toMatchObject({
      title: "Principal Engineer",
      description: null,
      version: 2,
      status: "draft",
    });

    await completeStoredDraftJob({
      transactions: harness.transactions,
      jobId: job.id,
    });

    const stale = await server.inject({
      method: "POST",
      url: `/v1/jobs/${job.id}/open`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildJobEtag({ jobId: job.id, version: 1 }),
      },
      payload: {},
    });
    expect(stale.statusCode).toBe(412);
    expect(stale.json()).toMatchObject({ code: "version_conflict" });

    const opened = await server.inject({
      method: "POST",
      url: `/v1/jobs/${job.id}/open`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildJobEtag({ jobId: job.id, version: 2 }),
      },
      payload: {},
    });
    expect(opened.statusCode).toBe(200);
    expect(opened.json<JobRepresentation>().status).toBe("open");
    expect(opened.headers.etag).toBe(
      buildJobEtag({ jobId: job.id, version: 3 }),
    );

    const closed = await server.inject({
      method: "POST",
      url: `/v1/jobs/${job.id}/close`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildJobEtag({ jobId: job.id, version: 3 }),
      },
      payload: {},
    });
    expect(closed.statusCode).toBe(200);
    expect(closed.json<JobRepresentation>().status).toBe("closed");

    const reopened = await server.inject({
      method: "POST",
      url: `/v1/jobs/${job.id}/reopen`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildJobEtag({ jobId: job.id, version: 4 }),
      },
      payload: {},
    });
    expect(reopened.statusCode).toBe(200);
    expect(reopened.json<JobRepresentation>().status).toBe("open");

    const invalid = await server.inject({
      method: "POST",
      url: `/v1/jobs/${job.id}/open`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildJobEtag({ jobId: job.id, version: 5 }),
      },
      payload: {},
    });
    expect(invalid.statusCode).toBe(409);
    expect(invalid.json()).toMatchObject({
      code: "invalid_status_transition",
    });

    const detail = await server.inject({
      method: "GET",
      url: `/v1/jobs/${job.id}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(detail.statusCode).toBe(200);
    expect(detail.headers.etag).toBe(
      buildJobEtag({ jobId: job.id, version: 5 }),
    );

    const listed = await server.inject({
      method: "GET",
      url: "/v1/jobs?status=open&limit=10",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(listed.statusCode).toBe(200);
    const listedBody: unknown = listed.json();
    expect(listedBody).toMatchObject({
      data: [
        {
          id: job.id,
          title: "Principal Engineer",
          status: "open",
        },
      ],
      page: { nextCursor: null },
    });
    if (
      typeof listedBody !== "object" ||
      listedBody === null ||
      !("data" in listedBody) ||
      !Array.isArray(listedBody.data)
    ) {
      throw new Error("expected jobs list body");
    }
    const listedItem = listedBody.data[0] as Record<string, unknown> | undefined;
    expect(listedItem).toBeDefined();
    expect(listedItem).toHaveProperty("jobSections");
    expect(listedItem).toHaveProperty("department");
    expect(listedItem).not.toHaveProperty("hiringProcess");

    const badCursor = await server.inject({
      method: "GET",
      url: "/v1/jobs?status=draft&cursor=not-a-cursor",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(badCursor.statusCode).toBe(400);
    expect(badCursor.json()).toMatchObject({ code: "invalid_cursor" });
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
