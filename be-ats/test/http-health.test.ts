import { afterEach, describe, expect, it } from "vitest";

import { buildHttpServer } from "../src/adapters/http/server.js";

describe("health endpoints", () => {
  const servers: Array<ReturnType<typeof buildHttpServer>> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(async (server) => server.close()));
  });

  it("reports liveness without consulting database readiness", async () => {
    let readinessChecks = 0;
    const server = buildHttpServer({
      isReady: () => {
        readinessChecks += 1;
        return Promise.resolve(false);
      },
    });
    servers.push(server);

    const response = await server.inject({
      method: "GET",
      url: "/health/live",
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok" });
    expect(readinessChecks).toBe(0);
  });

  it.each([
    { databaseReady: true, statusCode: 200, body: { status: "ok" } },
    {
      databaseReady: false,
      statusCode: 503,
      body: { status: "not_ready" },
    },
  ])(
    "maps database and schema readiness to HTTP",
    async ({ databaseReady, statusCode, body }) => {
      const server = buildHttpServer({
        isReady: () => Promise.resolve(databaseReady),
      });
      servers.push(server);

      const response = await server.inject({
        method: "GET",
        url: "/health/ready",
      });

      expect(response.statusCode).toBe(statusCode);
      expect(response.json()).toEqual(body);
    },
  );
});
