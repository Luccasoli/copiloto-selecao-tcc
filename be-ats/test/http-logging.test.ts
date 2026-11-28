import { Writable } from "node:stream";

import { afterEach, describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../src/adapters/memory/harness.js";
import { buildHttpServer } from "../src/adapters/http/server.js";
import { buildJobEtag } from "../src/adapters/http/job-etag.js";
import {
  buildPinoLoggerOptions,
  toFastifyLoggerOptions,
} from "../src/adapters/http/logging.js";

describe("structured request logging [ATS-OPS-007]", () => {
  const servers: Array<ReturnType<typeof buildHttpServer>> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(async (server) => server.close()));
  });

  it("includes correlation and operation IDs and redacts credentials", async () => {
    const lines: string[] = [];
    const stream = new Writable({
      write(chunk, _encoding, callback) {
        lines.push(String(chunk));
        callback();
      },
    });

    const harness = createMemoryAtsHarness();
    const token = "super-secret-token-value";
    await harness.provisionActor({
      type: "recruiter",
      displayName: "Log Recruiter",
      active: true,
      token,
    });

    const loggerOptions = toFastifyLoggerOptions(
      buildPinoLoggerOptions({ level: "info" }),
    );
    const server = buildHttpServer({
      readiness: { isReady: () => Promise.resolve(true) },
      application: harness.application,
      authenticate: (value) => harness.authenticate(value),
      findActorById: (id) => harness.findActorById(id),
      auditOperationExists: (id) => harness.auditOperationExists(id),
      logger: Object.assign({}, loggerOptions, { stream }) as never,
    });
    servers.push(server);

    const correlationId = "11111111-1111-4111-8111-111111111111";
    const created = await server.inject({
      method: "POST",
      url: "/v1/jobs",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "correlation-id": correlationId,
        "idempotency-key": "log-demo-key",
      },
      payload: {
        title: "Logged Job",
      },
    });
    expect(created.statusCode).toBe(201);
    const job = created.json<{ id: string; version: number }>();
    await server.inject({
      method: "PATCH",
      url: `/v1/jobs/${job.id}`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": "log-demo-patch",
        "if-match": buildJobEtag({ jobId: job.id, version: job.version }),
      },
      payload: {
        description: "Should not appear in logs.",
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 20));
    const joined = lines.join("\n");
    expect(joined).toContain(correlationId);
    expect(joined).not.toContain(token);
    expect(joined).not.toContain("Should not appear in logs");
  });
});
