import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../src/adapters/memory/harness.js";
import { buildHttpServer } from "../src/adapters/http/server.js";

describe("POST /v1/jobs [ATS-HTTP-createJob]", () => {
  const servers: Array<ReturnType<typeof buildHttpServer>> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(async (server) => server.close()));
  });

  it("creates a draft Job and returns 201 with Location and operation headers", async () => {
    const harness = createMemoryAtsHarness({
      createId: sequentialIds([
        "11111111-1111-4111-8111-111111111111",
        "22222222-2222-4222-8222-222222222222",
        "33333333-3333-4333-8333-333333333333",
        "44444444-4444-4444-8444-444444444444",
        "55555555-5555-4555-8555-555555555555",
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
    const response = await server.inject({
      method: "POST",
      url: "/v1/jobs",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "correlation-id": correlationId,
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: {
        title: "Staff Engineer",
      },
    });

    expect(response.statusCode).toBe(201);
    expect(response.headers["location"]).toBe(
      "/v1/jobs/11111111-1111-4111-8111-111111111111",
    );
    expect(response.headers["correlation-id"]).toBe(correlationId);
    expect(response.headers["operation-id"]).toBe(
      "55555555-5555-4555-8555-555555555555",
    );
    expect(response.json()).toMatchObject({
      id: "11111111-1111-4111-8111-111111111111",
      title: "Staff Engineer",
      description: null,
      status: "draft",
      version: 1,
      createdAt: "2026-07-18T13:00:00.000Z",
      updatedAt: "2026-07-18T13:00:00.000Z",
      jobSections: {
        hiring_process: { status: "complete", missingFields: [] },
        evaluation_rubric: {
          status: "incomplete",
          missingFields: ["criteria"],
        },
      },
      hiringProcess: {
        stages: [
          {
            id: "22222222-2222-4222-8222-222222222222",
            name: "Triagem",
            position: 0,
          },
          {
            id: "33333333-3333-4333-8333-333333333333",
            name: "Entrevista",
            position: 1,
          },
          {
            id: "44444444-4444-4444-8444-444444444444",
            name: "Oferta",
            position: 2,
          },
        ],
      },
      evaluationRubric: {
        stages: [],
      },
    });
  });

  it("requires Idempotency-Key before dispatch", async () => {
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
      url: "/v1/jobs",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      payload: {
        title: "Staff Engineer",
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
    await expect(harness.countAuditEntries()).resolves.toBe(0);
  });

  it("replays an exact POST without creating another audit entry", async () => {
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

    const headers = {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "idempotency-key": `key-${randomUUID()}`,
    };
    const payload = {
      title: "Staff Engineer",
    };

    const first = await server.inject({
      method: "POST",
      url: "/v1/jobs",
      headers,
      payload,
    });
    expect(first.statusCode).toBe(201);
    const audits = await harness.countAuditEntries();

    const second = await server.inject({
      method: "POST",
      url: "/v1/jobs",
      headers: {
        ...headers,
        "correlation-id": randomUUID(),
      },
      payload,
    });

    expect(second.statusCode).toBe(201);
    expect(second.headers["operation-id"]).toBe(first.headers["operation-id"]);
    expect(second.headers["location"]).toBe(first.headers["location"]);
    expect(second.json()).toEqual(first.json());
    await expect(harness.countAuditEntries()).resolves.toBe(audits);
  });

  it("returns a distinct conflict when the idempotency key is reused with another payload", async () => {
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

    const key = `key-${randomUUID()}`;
    await server.inject({
      method: "POST",
      url: "/v1/jobs",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": key,
      },
      payload: {
        title: "First",
      },
    });

    const response = await server.inject({
      method: "POST",
      url: "/v1/jobs",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": key,
      },
      payload: {
        title: "Second",
      },
    });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({
      status: 409,
      code: "idempotency_key_reuse",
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
