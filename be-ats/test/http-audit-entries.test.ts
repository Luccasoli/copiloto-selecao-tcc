import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../src/adapters/memory/harness.js";
import { buildHttpServer } from "../src/adapters/http/server.js";

describe("Audit Entries HTTP [ATS-HTTP-004]", () => {
  const servers: Array<ReturnType<typeof buildHttpServer>> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(async (server) => server.close()));
  });

  it("lists Audit Entries read-only with filters and rejects mutating methods", async () => {
    let clock = new Date("2026-07-18T13:00:00.000Z");
    const harness = createMemoryAtsHarness({
      now: () => clock,
    });
    const token = `token-${randomUUID()}`;
    await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token,
    });
    const server = buildHttpServer({
      readiness: { isReady: () => Promise.resolve(true) },
      application: harness.application,
      authenticate: (tokenValue) => harness.authenticate(tokenValue),
      findActorById: (id) => harness.findActorById(id),
      auditOperationExists: (operationId) =>
        harness.auditOperationExists(operationId),
    });
    servers.push(server);

    for (const [index, title] of ["A", "B"].entries()) {
      clock = new Date(`2026-07-18T1${String(index)}:00:00.000Z`);
      const created = await server.inject({
        method: "POST",
        url: "/v1/jobs",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          "idempotency-key": `key-${randomUUID()}`,
        },
        payload: {
          title: `Job ${title}`,
        },
      });
      expect(created.statusCode).toBe(201);
    }

    const firstPage = await server.inject({
      method: "GET",
      url: "/v1/audit-entries?operationName=createJob&limit=1",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(firstPage.statusCode).toBe(200);
    const pageBody = firstPage.json<{
      data: Array<{
        operationId: string;
        operationName: string;
        result: string;
        resources: Array<{ resourceType: string; resourceId: string }>;
        payload: { schemaName: string; schemaVersion: number };
      }>;
      page: { nextCursor: string | null };
    }>();
    expect(pageBody.data).toHaveLength(1);
    expect(pageBody.data[0]).toMatchObject({
      operationName: "createJob",
      result: "succeeded",
      payload: { schemaName: "createJob", schemaVersion: 1 },
    });
    expect(pageBody.page.nextCursor).not.toBeNull();
    const nextCursor = pageBody.page.nextCursor;
    if (nextCursor === null) {
      throw new Error("expected next cursor");
    }

    const jobId = pageBody.data[0]?.resources[0]?.resourceId;
    if (jobId === undefined) {
      throw new Error("expected job resource");
    }

    const filtered = await server.inject({
      method: "GET",
      url: `/v1/audit-entries?operationName=createJob&resourceType=job&resourceId=${jobId}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(filtered.statusCode).toBe(200);
    expect(filtered.json()).toMatchObject({
      data: [
        {
          operationName: "createJob",
          resources: [{ resourceType: "job", resourceId: jobId }],
        },
      ],
      page: { nextCursor: null },
    });

    const auditsBefore = await harness.countAuditEntries();
    const again = await server.inject({
      method: "GET",
      url: "/v1/audit-entries?result=succeeded",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(again.statusCode).toBe(200);
    expect(await harness.countAuditEntries()).toBe(auditsBefore);

    for (const method of ["POST", "PUT", "PATCH", "DELETE"] as const) {
      const response = await server.inject({
        method,
        url: "/v1/audit-entries",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          "idempotency-key": `key-${randomUUID()}`,
        },
        payload: {},
      });
      expect(response.statusCode).toBe(404);
    }

    const mismatched = await server.inject({
      method: "GET",
      url: `/v1/audit-entries?result=rejected&cursor=${encodeURIComponent(nextCursor)}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(mismatched.statusCode).toBe(400);
    expect(mismatched.json()).toMatchObject({ code: "invalid_cursor" });
  });
});
