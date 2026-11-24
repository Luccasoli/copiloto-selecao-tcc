import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { buildHttpServer } from "../src/adapters/http/server.js";
import { createPostgresAtsHarness } from "../src/adapters/postgres/harness.js";
import { createIsolatedPostgres } from "./support/isolated-postgres.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.runIf(testDatabaseUrl)(
  "authenticated HTTP query with PostgreSQL [ATS-HTTP-009]",
  () => {
    let isolated: Awaited<ReturnType<typeof createIsolatedPostgres>>;
    let harness: ReturnType<typeof createPostgresAtsHarness>;
    let server: ReturnType<typeof buildHttpServer>;

    beforeAll(async () => {
      if (testDatabaseUrl === undefined) {
        throw new Error("TEST_DATABASE_URL is required");
      }
      isolated = await createIsolatedPostgres(testDatabaseUrl);
      harness = createPostgresAtsHarness(isolated.database);
      server = buildHttpServer({
        readiness: { isReady: () => Promise.resolve(true) },
        application: harness.application,
        authenticate: (token) => harness.authenticate(token),
        findActorById: (id) => harness.findActorById(id),
        auditOperationExists: (operationId) =>
          harness.auditOperationExists(operationId),
      });
    });

    afterAll(async () => {
      await server.close();
      await isolated.cleanup();
    });

    it("authenticates a Recruiter and returns jobs through query", async () => {
      const token = `token-${randomUUID()}`;
      await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token,
      });

      const response = await server.inject({
        method: "GET",
        url: "/v1/jobs",
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers["correlation-id"]).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
      expect(response.json()).toEqual({
        data: [],
        page: { nextCursor: null },
      });
    });
  },
);
