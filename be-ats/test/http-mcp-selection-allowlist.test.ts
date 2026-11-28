import { createHash, randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../src/adapters/memory/harness.js";
import {
  isJobRepresentation,
} from "../src/application/ats-application.js";
import { SEED_SELECTION_COPILOT } from "../src/demo/seed-constants.js";
import { completeStoredDraftJob } from "./support/complete-job.js";
import {
  callTool,
  jsonFromTool,
  mcpHeaders,
  provisionSelectionCopilot,
  toolNames,
  toolResult,
} from "./support/mcp-http.js";

function fingerprintFor(payload: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");
}

describe("MCP Selection allowlist tools [ATS-MCP-selection-allowlist]", () => {
  const servers: Array<Awaited<ReturnType<typeof provisionSelectionCopilot>>["server"]> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(async (server) => server.close()));
  });

  it("lists only selection allowlist tools for the selection copilot Actor", async () => {
    const harness = createMemoryAtsHarness();
    const { server } = await provisionSelectionCopilot(harness);
    servers.push(server);

    const response = await server.inject({
      method: "POST",
      url: "/mcp",
      headers: mcpHeaders(SEED_SELECTION_COPILOT.token),
      payload: {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/list",
        params: {},
      },
    });

    expect(response.statusCode).toBe(200);
    expect(toolNames(response).sort()).toEqual(
      [...SEED_SELECTION_COPILOT.allowedOperations].sort(),
    );
  });

  it("rejects createJob outside the selection allowlist with operation_not_allowed", async () => {
    const harness = createMemoryAtsHarness();
    const { recruiter, server } = await provisionSelectionCopilot(harness);
    servers.push(server);

    const response = await callTool(server, {
      token: SEED_SELECTION_COPILOT.token,
      delegatedRecruiterId: recruiter.id,
      name: "createJob",
      arguments: {
        title: "Forbidden",
        idempotencyKey: `key-${randomUUID()}`,
      },
    });

    expect(response.statusCode).toBe(200);
    const result = toolResult(response);
    expect(result.isError).toBe(true);
    expect(jsonFromTool(result)).toMatchObject({
      outcome: "rejected",
      code: "operation_not_allowed",
    });
  });

  it("allows getJob and listApplications with Delegated-Recruiter-Id over HTTP MCP", async () => {
    const harness = createMemoryAtsHarness();
    const { recruiter, server } = await provisionSelectionCopilot(harness);
    servers.push(server);

    const created = await harness.application.execute(
      { type: "createJob", title: "Selection Probe Role" },
      {
        actor: recruiter,
        correlationId: randomUUID(),
        idempotency: {
          key: `key-${randomUUID()}`,
          fingerprint: fingerprintFor({ type: "createJob" }),
        },
      },
    );
    expect(created.outcome).toBe("succeeded");
    if (created.outcome !== "succeeded" || !isJobRepresentation(created.value)) {
      throw new Error("expected createJob");
    }

    await completeStoredDraftJob({
      transactions: harness.transactions,
      jobId: created.value.id,
    });

    const opened = await harness.application.execute(
      {
        type: "openJob",
        jobId: created.value.id,
        expectedVersion: created.value.version,
      },
      {
        actor: recruiter,
        correlationId: randomUUID(),
        idempotency: {
          key: `key-${randomUUID()}`,
          fingerprint: fingerprintFor({ type: "openJob" }),
        },
      },
    );
    expect(opened.outcome).toBe("succeeded");

    const jobQuery = await callTool(server, {
      token: SEED_SELECTION_COPILOT.token,
      delegatedRecruiterId: recruiter.id,
      name: "getJob",
      arguments: { jobId: created.value.id },
    });
    expect(jsonFromTool(toolResult(jobQuery))).toMatchObject({
      outcome: "succeeded",
      value: { id: created.value.id },
    });

    const listResult = await callTool(server, {
      token: SEED_SELECTION_COPILOT.token,
      delegatedRecruiterId: recruiter.id,
      name: "listApplications",
      arguments: { jobId: created.value.id },
    });
    expect(jsonFromTool(toolResult(listResult))).toMatchObject({
      outcome: "succeeded",
      value: { data: [] },
    });
  });
});
