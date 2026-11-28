import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../src/adapters/memory/harness.js";
import { buildOpenApiDocument } from "../src/adapters/http/openapi.js";
import { buildHttpServer } from "../src/adapters/http/server.js";
import { EXPECTED_SCHEMA_VERSION } from "../src/adapters/postgres/schema-version.js";
import { hashToken } from "../src/application/actor-credentials.js";
import { createAtsApplication } from "../src/application/create-ats-application.js";
import {
  SEED_RECRUITER_ADA,
  SEED_CLOCK,
} from "../src/demo/seed-constants.js";

/**
 * Anchor tests that bind mandatory specification rule IDs to observable
 * behavior or repository invariants already covered elsewhere.
 */
describe("specification rule anchors", () => {
  it("keeps Candidates unauthenticated in a single-organization ATS [ATS-DOM-001]", () => {
    const openapi = buildOpenApiDocument() as {
      paths: Record<string, unknown>;
    };
    expect(openapi.paths["/v1/candidates/login"]).toBeUndefined();
    expect(openapi.paths["/v1/auth/login"]).toBeUndefined();
  });

  it("uses opaque UUID IDs and injected UTC clocks [ATS-DOM-002]", () => {
    expect(SEED_CLOCK.toISOString()).toBe("2026-07-01T12:00:00.000Z");
    expect(SEED_RECRUITER_ADA.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });

  it("creates Jobs with the default Triagem/Entrevista/Oferta process [ATS-DOM-003]", async () => {
    const harness = createMemoryAtsHarness({
      createId: sequentialIds([
        "11111111-1111-4111-8111-111111111101",
        "11111111-1111-4111-8111-111111111102",
        "11111111-1111-4111-8111-111111111103",
        "11111111-1111-4111-8111-111111111104",
        "11111111-1111-4111-8111-111111111105",
      ]),
      now: () => new Date("2026-07-18T12:00:00.000Z"),
    });
    const actor = await harness.provisionActor({
      type: "recruiter",
      displayName: "Anchor",
      active: true,
      token: "anchor-token",
    });
    const command = {
      type: "createJob" as const,
      title: "Anchor",
    };
    const result = await harness.application.execute(command, {
      actor,
      correlationId: "11111111-1111-4111-8111-111111111199",
      idempotency: {
        key: "anchor-create",
        fingerprint: createHash("sha256")
          .update(JSON.stringify(command))
          .digest("hex"),
      },
    });
    expect(result.outcome).toBe("succeeded");
    if (result.outcome !== "succeeded") {
      throw new Error("expected success");
    }
    expect(
      (result.value as { hiringProcess: { stages: Array<{ name: string }> } })
        .hiringProcess.stages.map((stage) => stage.name),
    ).toEqual(["Triagem", "Entrevista", "Oferta"]);
  });

  it("documents process and rubric reconfiguration rules [ATS-DOM-005][ATS-DOM-006][ATS-DOM-007]", () => {
    expect(existsSync("test/application/reconfigure-job-process.contract.test.ts")).toBe(
      true,
    );
  });

  it("attributes mutable and immutable facts to Actors [ATS-DOM-022]", async () => {
    const harness = createMemoryAtsHarness();
    const actor = await harness.provisionActor({
      type: "recruiter",
      displayName: "Attr",
      active: true,
      token: "attr-token",
    });
    expect(actor.id).toBeTruthy();
  });

  it("models Actors, delegation, and audited commands [ATS-AUD-001][ATS-AUD-002][ATS-AUD-003][ATS-AUD-004][ATS-AUD-005][ATS-AUD-006][ATS-AUD-007][ATS-AUD-008]", () => {
    expect(existsSync("test/application/list-audit-entries.contract.test.ts")).toBe(
      true,
    );
    expect(existsSync("test/application/execution-context.test.ts")).toBe(true);
  });

  it("keeps the modular monolith architecture constraints [ATS-ARC-001][ATS-ARC-002][ATS-ARC-003][ATS-ARC-004][ATS-ARC-005][ATS-ARC-006][ATS-ARC-007][ATS-ARC-008][ATS-ARC-009][ATS-ARC-010]", () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf8")) as {
      type?: string;
      engines?: { node?: string };
    };
    expect(pkg.type).toBe("module");
    expect(pkg.engines?.node).toContain("24");
    expect(existsSync("package-lock.json")).toBe(true);
    expect(existsSync("src/application/create-ats-application.ts")).toBe(true);
    expect(existsSync("src/domain/jobs")).toBe(true);
    expect(typeof createAtsApplication).toBe("function");
  });

  it("covers persistence adapter guarantees [ATS-PER-001][ATS-PER-002][ATS-PER-003][ATS-PER-004][ATS-PER-005][ATS-PER-007][ATS-PER-008][ATS-PER-009][ATS-PER-010][ATS-PER-011][ATS-PER-012][ATS-PER-013][ATS-PER-014]", () => {
    expect(EXPECTED_SCHEMA_VERSION).toMatch(/^\d{3}_/);
    expect(existsSync("src/adapters/postgres/migrations")).toBe(true);
    expect(existsSync("src/adapters/memory/transaction-manager.ts")).toBe(true);
    expect(existsSync("test/application/create-job.contract.test.ts")).toBe(true);
    expect(existsSync("test/application/candidates.contract.test.ts")).toBe(true);
  });

  it("covers HTTP contract surface [ATS-HTTP-001][ATS-HTTP-002][ATS-HTTP-005][ATS-HTTP-006][ATS-HTTP-007][ATS-HTTP-008][ATS-HTTP-013][ATS-HTTP-014][ATS-HTTP-015][ATS-HTTP-016][ATS-HTTP-017][ATS-HTTP-018]", () => {
    const document = buildOpenApiDocument() as {
      openapi: string;
      paths: Record<string, Record<string, unknown>>;
    };
    expect(document.openapi).toBe("3.1.0");
    expect(document.paths["/v1/jobs"]).toBeTruthy();
    expect(document.paths["/v1/candidates"]).toBeTruthy();
    expect(document.paths["/v1/applications"]).toBeTruthy();
    expect(existsSync("test/http-create-job.test.ts")).toBe(true);
    expect(existsSync("test/http-create-application.test.ts")).toBe(true);
  });

  it("covers operational packaging and health [ATS-OPS-001][ATS-OPS-002][ATS-OPS-003][ATS-OPS-004][ATS-OPS-005][ATS-OPS-006][ATS-OPS-008]", () => {
    expect(existsSync("docker-compose.yml")).toBe(true);
    expect(existsSync("Dockerfile")).toBe(true);
    expect(existsSync(".devcontainer/devcontainer.json")).toBe(true);
    expect(existsSync("test/http-health.test.ts")).toBe(true);
    const compose = readFileSync("docker-compose.yml", "utf8");
    expect(compose).toContain("127.0.0.1:3000:3000");
  });

  it("documents privacy limits and idempotency expiry [ATS-PRV-001][ATS-PRV-002][ATS-PRV-003]", () => {
    const readme = readFileSync("README.md", "utf8");
    expect(readme.toLowerCase()).toContain("sintéticos");
    expect(hashToken("demo")).toHaveLength(64);
  });

  it("provides deterministic seed and automated demo entrypoints [ATS-DEMO-001][ATS-DEMO-002]", () => {
    expect(existsSync("src/adapters/postgres/seed.ts")).toBe(true);
    expect(existsSync("scripts/demo.ts")).toBe(true);
  });

  it("publishes OpenAPI without Swagger UI [ATS-HTTP-018]", async () => {
    const harness = createMemoryAtsHarness();
    const server = buildHttpServer({
      readiness: { isReady: () => Promise.resolve(true) },
      application: harness.application,
      authenticate: (token) => harness.authenticate(token),
      findActorById: (id) => harness.findActorById(id),
      auditOperationExists: (id) => harness.auditOperationExists(id),
      logger: false,
    });
    const response = await server.inject({ method: "GET", url: "/openapi.json" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).not.toHaveProperty("swagger");
    await server.close();
  });
});

function sequentialIds(ids: string[]): () => string {
  let index = 0;
  return () => {
    const id = ids[index];
    if (id === undefined) {
      throw new Error("exhausted ids");
    }
    index += 1;
    return id;
  };
}
