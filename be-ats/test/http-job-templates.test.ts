import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../src/adapters/memory/harness.js";
import { buildHttpServer } from "../src/adapters/http/server.js";
import { buildJobTemplateEtag } from "../src/adapters/http/job-template-etag.js";
import type { JobTemplateRepresentation } from "../src/application/contracts/commands.js";

describe("Job Template HTTP create/get/list [ATS-HTTP-job-templates]", () => {
  const servers: Array<ReturnType<typeof buildHttpServer>> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(async (server) => server.close()));
  });

  it("creates, gets, and lists a Job Template via HTTP", async () => {
    const harness = createMemoryAtsHarness({
      createId: sequentialIds([
        "11111111-1111-4111-8111-111111111111",
        "22222222-2222-4222-8222-222222222222",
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

    const correlationId = randomUUID();
    const created = await server.inject({
      method: "POST",
      url: "/v1/job-templates",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "correlation-id": correlationId,
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: {
        name: "Staff Engineer Blueprint",
      },
    });

    expect(created.statusCode).toBe(201);
    expect(created.headers["location"]).toBe(
      "/v1/job-templates/11111111-1111-4111-8111-111111111111",
    );
    expect(created.headers["correlation-id"]).toBe(correlationId);
    expect(created.headers["operation-id"]).toBe(
      "22222222-2222-4222-8222-222222222222",
    );
    expect(created.headers.etag).toBe(
      buildJobTemplateEtag({
        templateId: "11111111-1111-4111-8111-111111111111",
        version: 1,
      }),
    );
    expect(created.json<JobTemplateRepresentation>()).toMatchObject({
      id: "11111111-1111-4111-8111-111111111111",
      name: "Staff Engineer Blueprint",
      version: 1,
      title: null,
      hiringProcess: { stages: [] },
      evaluationRubric: { stages: [] },
    });
    expect(created.json()).not.toHaveProperty("status");

    const got = await server.inject({
      method: "GET",
      url: "/v1/job-templates/11111111-1111-4111-8111-111111111111",
      headers: {
        authorization: `Bearer ${token}`,
      },
    });
    expect(got.statusCode).toBe(200);
    expect(got.headers.etag).toBe(
      buildJobTemplateEtag({
        templateId: "11111111-1111-4111-8111-111111111111",
        version: 1,
      }),
    );
    expect(got.json()).toMatchObject({
      id: "11111111-1111-4111-8111-111111111111",
      name: "Staff Engineer Blueprint",
    });

    const listed = await server.inject({
      method: "GET",
      url: "/v1/job-templates",
      headers: {
        authorization: `Bearer ${token}`,
      },
    });
    expect(listed.statusCode).toBe(200);
    const listedBody: unknown = listed.json();
    expect(listedBody).toMatchObject({
      data: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          name: "Staff Engineer Blueprint",
          title: null,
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
      throw new Error("expected job templates list body");
    }
    const listedItem = listedBody.data[0] as Record<string, unknown> | undefined;
    expect(listedItem).toBeDefined();
    expect(listedItem).toHaveProperty("jobSections");
    expect(listedItem).not.toHaveProperty("hiringProcess");
  });

  it("requires Idempotency-Key before createJobTemplate dispatch", async () => {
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

    const response = await server.inject({
      method: "POST",
      url: "/v1/job-templates",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      payload: {
        name: "Staff Engineer Blueprint",
      },
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers["content-type"]).toMatch(
      /application\/problem\+json/,
    );
    expect(response.json()).toMatchObject({
      status: 400,
      code: "idempotency_key_required",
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
