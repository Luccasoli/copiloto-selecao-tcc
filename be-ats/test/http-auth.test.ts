import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../src/adapters/memory/harness.js";
import { buildHttpServer } from "../src/adapters/http/server.js";

describe("authenticated HTTP queries [ATS-HTTP-009] [ATS-HTTP-012] [ATS-HTTP-018]", () => {
  const servers: Array<ReturnType<typeof buildHttpServer>> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(async (server) => server.close()));
  });

  it("lets a Recruiter list jobs through Fastify into query", async () => {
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

    const correlationId = randomUUID();
    const response = await server.inject({
      method: "GET",
      url: "/v1/jobs",
      headers: {
        authorization: `Bearer ${token}`,
        "correlation-id": correlationId,
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers["correlation-id"]).toBe(correlationId);
    expect(response.json()).toEqual({
      data: [],
      page: { nextCursor: null },
    });
  });

  it.each([
    {
      label: "missing bearer token",
      headers: {},
    },
    {
      label: "unknown token",
      headers: { authorization: `Bearer token-${randomUUID()}` },
    },
    {
      label: "inactive Actor",
      headers: async () => {
        const harness = createMemoryAtsHarness();
        const token = `token-${randomUUID()}`;
        await harness.provisionActor({
          type: "recruiter",
          displayName: "Ada Recruiter",
          active: false,
          token,
        });
        return {
          harness,
          headers: { authorization: `Bearer ${token}` },
        };
      },
    },
  ])("returns an indistinguishable 401 for $label", async (example) => {
    const prepared =
      typeof example.headers === "function"
        ? await example.headers()
        : {
            harness: createMemoryAtsHarness(),
            headers: example.headers,
          };

    if (!("authorization" in prepared.headers)) {
      await prepared.harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });
    }

    const server = buildAuthenticatedServer(prepared.harness);
    servers.push(server);

    const response = await server.inject({
      method: "GET",
      url: "/v1/jobs",
      headers: prepared.headers,
    });

    expect(response.statusCode).toBe(401);
    expect(response.headers["content-type"]).toMatch(
      /application\/problem\+json/,
    );
    const unauthorized = JSON.parse(response.body) as {
      status: number;
      title: string;
      code: string;
      detail: string;
    };
    expect(unauthorized).toMatchObject({
      status: 401,
      title: "Unauthorized",
      code: "unauthenticated",
    });
    expect(unauthorized.detail).not.toMatch(/inactive|unknown|missing/i);
  });

  it("rejects unknown response-facing query fields on the HTTP contract", async () => {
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
      method: "GET",
      url: "/v1/jobs?unexpected=1",
      headers: {
        authorization: `Bearer ${token}`,
      },
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers["content-type"]).toMatch(
      /application\/problem\+json/,
    );
    expect(response.json()).toMatchObject({
      status: 400,
      code: "invalid_input",
    });
  });

  it("returns 403 when a Recruiter sends Delegated-Recruiter-Id", async () => {
    const harness = createMemoryAtsHarness();
    const token = `token-${randomUUID()}`;
    const recruiter = await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token,
    });
    const server = buildAuthenticatedServer(harness);
    servers.push(server);

    const response = await server.inject({
      method: "GET",
      url: "/v1/jobs",
      headers: {
        authorization: `Bearer ${token}`,
        "delegated-recruiter-id": recruiter.id,
      },
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      status: 403,
      code: "delegation_not_allowed",
    });
  });

  it("publishes OpenAPI 3.1 generated from executable TypeBox schemas", async () => {
    const harness = createMemoryAtsHarness();
    const server = buildAuthenticatedServer(harness);
    servers.push(server);

    const response = await server.inject({
      method: "GET",
      url: "/openapi.json",
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      openapi: "3.1.0",
      components: {
        securitySchemes: {
          bearerAuth: {
            type: "http",
            scheme: "bearer",
          },
        },
      },
    });
    expect(response.json()).toHaveProperty("paths./v1/jobs.get");
    expect(response.json()).toHaveProperty("paths./v1/jobs.post");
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
