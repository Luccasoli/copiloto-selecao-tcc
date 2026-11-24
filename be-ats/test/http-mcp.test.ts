import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../src/adapters/memory/harness.js";
import { buildHttpServer } from "../src/adapters/http/server.js";
import { SEED_JOB_CREATION_COPILOT } from "../src/demo/seed-constants.js";
import {
  buildAuthenticatedServer,
  jsonFromTool,
  mcpHeaders,
  toolNames,
  toolResult,
} from "./support/mcp-http.js";

describe("MCP Streamable HTTP [ATS-MCP]", () => {
  const servers: Array<ReturnType<typeof buildHttpServer>> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(async (server) => server.close()));
  });

  it("rejects an unauthenticated MCP session the same way REST does", async () => {
    const harness = createMemoryAtsHarness();
    await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token: `token-${randomUUID()}`,
    });
    const server = buildAuthenticatedServer(harness);
    servers.push(server);

    const response = await server.inject({
      method: "POST",
      url: "/mcp",
      headers: {
        accept: "application/json, text/event-stream",
        "content-type": "application/json",
      },
      payload: {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/list",
      },
    });

    expect(response.statusCode).toBe(401);
    expect(response.headers["content-type"]).toMatch(
      /application\/problem\+json/,
    );
    expect(response.json()).toMatchObject({
      status: 401,
      title: "Unauthorized",
      code: "unauthenticated",
    });
  });

  it("lists the copiloto Actor allowlist and hides hire, move, notes, Candidate, and closeJob", async () => {
    const harness = createMemoryAtsHarness();
    await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token: `token-${randomUUID()}`,
    });
    await harness.provisionActor({
      id: SEED_JOB_CREATION_COPILOT.id,
      type: "automation",
      displayName: SEED_JOB_CREATION_COPILOT.displayName,
      active: true,
      token: SEED_JOB_CREATION_COPILOT.token,
      allowedOperations: [...SEED_JOB_CREATION_COPILOT.allowedOperations],
    });
    const server = buildAuthenticatedServer(harness);
    servers.push(server);

    const response = await server.inject({
      method: "POST",
      url: "/mcp",
      headers: {
        authorization: `Bearer ${SEED_JOB_CREATION_COPILOT.token}`,
        accept: "application/json, text/event-stream",
        "content-type": "application/json",
      },
      payload: {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/list",
      },
    });

    expect(response.statusCode).toBe(200);
    const names = toolNames(response);
    expect(names.sort()).toEqual(
      [...SEED_JOB_CREATION_COPILOT.allowedOperations].sort(),
    );
    expect(names).not.toContain("hireApplication");
    expect(names).not.toContain("moveApplication");
    expect(names).not.toContain("addApplicationNote");
    expect(names).not.toContain("createCandidate");
    expect(names).not.toContain("listCandidates");
    expect(names).not.toContain("getCandidate");
    expect(names).not.toContain("closeJob");
  });

  it("lists a broader tool set for a Recruiter than for the copiloto Actor", async () => {
    const harness = createMemoryAtsHarness();
    const recruiterToken = `token-${randomUUID()}`;
    await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token: recruiterToken,
    });
    await harness.provisionActor({
      id: SEED_JOB_CREATION_COPILOT.id,
      type: "automation",
      displayName: SEED_JOB_CREATION_COPILOT.displayName,
      active: true,
      token: SEED_JOB_CREATION_COPILOT.token,
      allowedOperations: [...SEED_JOB_CREATION_COPILOT.allowedOperations],
    });
    const server = buildAuthenticatedServer(harness);
    servers.push(server);

    const copilotResponse = await server.inject({
      method: "POST",
      url: "/mcp",
      headers: mcpHeaders(SEED_JOB_CREATION_COPILOT.token),
      payload: { jsonrpc: "2.0", id: 1, method: "tools/list" },
    });
    const recruiterResponse = await server.inject({
      method: "POST",
      url: "/mcp",
      headers: mcpHeaders(recruiterToken),
      payload: { jsonrpc: "2.0", id: 2, method: "tools/list" },
    });

    const copilotNames = new Set(toolNames(copilotResponse));
    const recruiterNames = toolNames(recruiterResponse);

    expect(recruiterNames.length).toBeGreaterThan(copilotNames.size);
    expect(recruiterNames).toEqual(expect.arrayContaining([...copilotNames]));
    expect(recruiterNames).toContain("hireApplication");
    expect(recruiterNames).toContain("moveApplication");
    expect(recruiterNames).toContain("addApplicationNote");
    expect(recruiterNames).toContain("createCandidate");
    expect(recruiterNames).toContain("closeJob");
    expect(copilotNames.has("hireApplication")).toBe(false);
    expect(copilotNames.has("closeJob")).toBe(false);
  });

  it("creates a Job via createJob and returns the same record from getJob, auditing both identities", async () => {
    const harness = createMemoryAtsHarness();
    const recruiter = await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token: `token-${randomUUID()}`,
    });
    const copiloto = await harness.provisionActor({
      id: SEED_JOB_CREATION_COPILOT.id,
      type: "automation",
      displayName: SEED_JOB_CREATION_COPILOT.displayName,
      active: true,
      token: SEED_JOB_CREATION_COPILOT.token,
      allowedOperations: [...SEED_JOB_CREATION_COPILOT.allowedOperations],
    });
    const server = buildAuthenticatedServer(harness);
    servers.push(server);

    const created = await server.inject({
      method: "POST",
      url: "/mcp",
      headers: mcpHeaders(SEED_JOB_CREATION_COPILOT.token, {
        "delegated-recruiter-id": recruiter.id,
      }),
      payload: {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "createJob",
          arguments: {
            title: "Staff Engineer",
            idempotencyKey: `key-${randomUUID()}`,
          },
        },
      },
    });

    expect(created.statusCode).toBe(200);
    const createdTool = toolResult(created);
    expect(createdTool.isError).not.toBe(true);
    const createdPayload = jsonFromTool(createdTool);
    expect(createdPayload).toMatchObject({
      outcome: "succeeded",
      value: {
        title: "Staff Engineer",
        status: "draft",
      },
    });
    const job = createdPayload.value as { id: string; title: string };
    expect(typeof createdPayload.operationId).toBe("string");

    const fetched = await server.inject({
      method: "POST",
      url: "/mcp",
      headers: mcpHeaders(SEED_JOB_CREATION_COPILOT.token, {
        "delegated-recruiter-id": recruiter.id,
      }),
      payload: {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: {
          name: "getJob",
          arguments: { jobId: job.id },
        },
      },
    });

    expect(fetched.statusCode).toBe(200);
    const fetchedTool = toolResult(fetched);
    expect(fetchedTool.isError).not.toBe(true);
    expect(jsonFromTool(fetchedTool)).toMatchObject({
      outcome: "succeeded",
      value: {
        id: job.id,
        title: "Staff Engineer",
        status: "draft",
      },
    });

    const audit = await harness.findAuditEntry(
      createdPayload.operationId as string,
    );
    expect(audit).toMatchObject({
      operationName: "createJob",
      result: "succeeded",
      actorId: copiloto.id,
      delegatedRecruiterId: recruiter.id,
    });
  });

  it("rejects a mutating tool without idempotencyKey with the same code REST uses without Idempotency-Key", async () => {
    const harness = createMemoryAtsHarness();
    const recruiter = await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token: `token-${randomUUID()}`,
    });
    await harness.provisionActor({
      id: SEED_JOB_CREATION_COPILOT.id,
      type: "automation",
      displayName: SEED_JOB_CREATION_COPILOT.displayName,
      active: true,
      token: SEED_JOB_CREATION_COPILOT.token,
      allowedOperations: [...SEED_JOB_CREATION_COPILOT.allowedOperations],
    });
    const server = buildAuthenticatedServer(harness);
    servers.push(server);

    const response = await server.inject({
      method: "POST",
      url: "/mcp",
      headers: mcpHeaders(SEED_JOB_CREATION_COPILOT.token, {
        "delegated-recruiter-id": recruiter.id,
      }),
      payload: {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "createJob",
          arguments: { title: "Staff Engineer" },
        },
      },
    });

    expect(response.statusCode).toBe(200);
    const result = toolResult(response);
    expect(result.isError).toBe(true);
    expect(jsonFromTool(result)).toMatchObject({
      outcome: "rejected",
      code: "idempotency_key_required",
    });
    await expect(harness.countAuditEntries()).resolves.toBe(0);
  });

  it("does not persist a Job when the copiloto omits Delegated-Recruiter-Id", async () => {
    const harness = createMemoryAtsHarness();
    const recruiter = await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token: `token-${randomUUID()}`,
    });
    await harness.provisionActor({
      id: SEED_JOB_CREATION_COPILOT.id,
      type: "automation",
      displayName: SEED_JOB_CREATION_COPILOT.displayName,
      active: true,
      token: SEED_JOB_CREATION_COPILOT.token,
      allowedOperations: [...SEED_JOB_CREATION_COPILOT.allowedOperations],
    });
    const server = buildAuthenticatedServer(harness);
    servers.push(server);

    const response = await server.inject({
      method: "POST",
      url: "/mcp",
      headers: mcpHeaders(SEED_JOB_CREATION_COPILOT.token),
      payload: {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "createJob",
          arguments: {
            title: "Bot Only Draft",
            idempotencyKey: `key-${randomUUID()}`,
          },
        },
      },
    });

    expect(response.statusCode).toBe(200);
    const result = toolResult(response);
    expect(result.isError).toBe(true);
    expect(jsonFromTool(result)).toMatchObject({
      outcome: "rejected",
      code: "invalid_delegation",
    });
    await expect(harness.countAuditEntries()).resolves.toBe(0);

    const listed = await harness.application.query(
      { type: "listJobs" },
      {
        actor: recruiter,
        correlationId: randomUUID(),
      },
    );
    expect(listed.outcome).toBe("succeeded");
    if (listed.outcome === "succeeded" && "data" in listed.value) {
      expect(listed.value.data).toEqual([]);
    }
  });

  it("keeps /health/live and GET /v1/jobs working on the same listen port", async () => {
    const harness = createMemoryAtsHarness();
    const recruiterToken = `token-${randomUUID()}`;
    await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token: recruiterToken,
    });
    const server = buildAuthenticatedServer(harness);
    servers.push(server);

    const live = await server.inject({ method: "GET", url: "/health/live" });
    expect(live.statusCode).toBe(200);
    expect(live.json()).toEqual({ status: "ok" });

    const jobs = await server.inject({
      method: "GET",
      url: "/v1/jobs",
      headers: { authorization: `Bearer ${recruiterToken}` },
    });
    expect(jobs.statusCode).toBe(200);
    expect(jobs.json()).toEqual({
      data: [],
      page: { nextCursor: null },
    });
  });

  it("ignores a client-supplied type on listJobs and does not dump audit entries", async () => {
    const harness = createMemoryAtsHarness();
    const recruiterToken = `token-${randomUUID()}`;
    await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token: recruiterToken,
    });
    await harness.provisionActor({
      id: SEED_JOB_CREATION_COPILOT.id,
      type: "automation",
      displayName: SEED_JOB_CREATION_COPILOT.displayName,
      active: true,
      token: SEED_JOB_CREATION_COPILOT.token,
      allowedOperations: [...SEED_JOB_CREATION_COPILOT.allowedOperations],
    });
    const server = buildAuthenticatedServer(harness);
    servers.push(server);

    const created = await server.inject({
      method: "POST",
      url: "/v1/jobs",
      headers: {
        authorization: `Bearer ${recruiterToken}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: { title: "Pinned Type Role" },
    });
    expect(created.statusCode).toBe(201);

    const listed = await server.inject({
      method: "POST",
      url: "/mcp",
      headers: mcpHeaders(SEED_JOB_CREATION_COPILOT.token),
      payload: {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "listJobs",
          arguments: { type: "suggestJobSources" },
        },
      },
    });

    expect(listed.statusCode).toBe(200);
    const result = toolResult(listed);
    expect(result.isError).not.toBe(true);
    const payload = jsonFromTool(result);
    expect(payload.outcome).toBe("succeeded");
    const value = payload.value as {
      data?: Array<Record<string, unknown>>;
    };
    expect(value.data).toEqual([
      expect.objectContaining({
        title: "Pinned Type Role",
        status: "draft",
      }),
    ]);
    expect(value.data?.[0]).not.toHaveProperty("operationName");
    expect(value.data?.[0]).not.toHaveProperty("payload");
  });
});
