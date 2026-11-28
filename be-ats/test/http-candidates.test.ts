import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../src/adapters/memory/harness.js";
import { buildHttpServer } from "../src/adapters/http/server.js";
import { buildCandidateEtag } from "../src/adapters/http/candidate-etag.js";

describe("Candidates HTTP [ATS-HTTP-candidates]", () => {
  const servers: Array<ReturnType<typeof buildHttpServer>> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(async (server) => server.close()));
  });

  it("creates, details, updates and lists Candidates with ETag and If-Match", async () => {
    const harness = createMemoryAtsHarness({
      createId: sequentialIds([
        "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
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

    const createResponse = await server.inject({
      method: "POST",
      url: "/v1/candidates",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: {
        name: "Ada Lovelace",
        email: "Ada@Example.COM",
      },
    });

    expect(createResponse.statusCode).toBe(201);
    expect(createResponse.headers["location"]).toBe(
      "/v1/candidates/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    );
    expect(createResponse.headers["etag"]).toBe(
      '"candidate:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa:1"',
    );
    expect(createResponse.json()).toEqual({
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      name: "Ada Lovelace",
      email: "Ada@Example.COM",
      version: 1,
      createdAt: "2026-07-18T13:00:00.000Z",
      updatedAt: "2026-07-18T13:00:00.000Z",
    });

    const detail = await server.inject({
      method: "GET",
      url: "/v1/candidates/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(detail.statusCode).toBe(200);
    expect(detail.headers["etag"]).toBe(
      buildCandidateEtag({
        candidateId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        version: 1,
      }),
    );

    const update = await server.inject({
      method: "PATCH",
      url: "/v1/candidates/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": '"candidate:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa:1"',
      },
      payload: { name: "Augusta Ada" },
    });
    expect(update.statusCode).toBe(200);
    expect(update.headers["etag"]).toBe(
      '"candidate:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa:2"',
    );
    expect(update.json()).toMatchObject({
      name: "Augusta Ada",
      email: "Ada@Example.COM",
      version: 2,
    });

    const listed = await server.inject({
      method: "GET",
      url: "/v1/candidates?q=augusta",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(listed.statusCode).toBe(200);
    expect(listed.json()).toEqual({
      data: [
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          name: "Augusta Ada",
          email: "Ada@Example.COM",
          applicationCount: 0,
        },
      ],
      page: { nextCursor: null },
    });
  });

  it("returns 409 for email conflicts and 428 without If-Match", async () => {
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

    await server.inject({
      method: "POST",
      url: "/v1/candidates",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: { name: "First", email: "shared@example.com" },
    });

    const conflict = await server.inject({
      method: "POST",
      url: "/v1/candidates",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: { name: "Second", email: "Shared@Example.COM" },
    });
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json()).toMatchObject({ code: "email_conflict" });

    const created = await server.inject({
      method: "POST",
      url: "/v1/candidates",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: { name: "Other", email: "other@example.com" },
    });
    expect(created.statusCode).toBe(201);
    const location = created.headers.location;
    expect(typeof location).toBe("string");
    if (typeof location !== "string") {
      throw new Error("expected Location header");
    }

    const missingIfMatch = await server.inject({
      method: "PATCH",
      url: location,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: { name: "Renamed" },
    });
    expect(missingIfMatch.statusCode).toBe(428);
    expect(missingIfMatch.json()).toMatchObject({
      code: "if_match_required",
    });
  });

  it("does not expose a Candidate delete route", async () => {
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
      method: "DELETE",
      url: "/v1/candidates/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(response.statusCode).toBe(404);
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
