import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import {
  buildExecutionContext,
  type TransportIdentityHeaders,
} from "../../src/application/build-execution-context.js";

describe("execution context construction [ATS-HTTP-011] [ATS-HTTP-012]", () => {
  it("accepts a valid Correlation-Id and returns it", async () => {
    const harness = createMemoryAtsHarness();
    const token = `token-${randomUUID()}`;
    await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token,
    });
    const correlationId = randomUUID();

    const result = await buildExecutionContext({
      authenticate: (value) => harness.authenticate(value),
      findActorById: (id) => harness.findActorById(id),
      auditOperationExists: () => Promise.resolve(false),
      bearerToken: token,
      headers: { correlationId },
    });

    expect(result).toMatchObject({
      outcome: "authenticated",
      context: { correlationId },
    });
  });

  it("generates a Correlation-Id when Correlation-Id is omitted", async () => {
    const harness = createMemoryAtsHarness();
    const token = `token-${randomUUID()}`;
    await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token,
    });

    const result = await buildExecutionContext({
      authenticate: (value) => harness.authenticate(value),
      findActorById: (id) => harness.findActorById(id),
      auditOperationExists: () => Promise.resolve(false),
      bearerToken: token,
      headers: {},
    });

    expect(result.outcome).toBe("authenticated");
    if (result.outcome !== "authenticated") {
      return;
    }
    expect(result.context.correlationId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });

  it("rejects an invalid Correlation-Id", async () => {
    const harness = createMemoryAtsHarness();
    const token = `token-${randomUUID()}`;
    await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token,
    });

    const result = await buildExecutionContext({
      authenticate: (value) => harness.authenticate(value),
      findActorById: (id) => harness.findActorById(id),
      auditOperationExists: () => Promise.resolve(false),
      bearerToken: token,
      headers: { correlationId: "not-a-uuid" },
    });

    expect(result).toEqual({
      outcome: "rejected",
      code: "invalid_correlation_id",
    });
  });

  it("accepts a Causation-Id that identifies a prior audited operation", async () => {
    const harness = createMemoryAtsHarness();
    const token = `token-${randomUUID()}`;
    await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token,
    });
    const causationId = randomUUID();

    const result = await buildExecutionContext({
      authenticate: (value) => harness.authenticate(value),
      findActorById: (id) => harness.findActorById(id),
      auditOperationExists: (operationId) =>
        Promise.resolve(operationId === causationId),
      bearerToken: token,
      headers: { causationId },
    });

    expect(result).toMatchObject({
      outcome: "authenticated",
      context: { causationId },
    });
  });

  it("rejects a Causation-Id that does not identify a prior audited operation", async () => {
    const harness = createMemoryAtsHarness();
    const token = `token-${randomUUID()}`;
    await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token,
    });

    const result = await buildExecutionContext({
      authenticate: (value) => harness.authenticate(value),
      findActorById: (id) => harness.findActorById(id),
      auditOperationExists: () => Promise.resolve(false),
      bearerToken: token,
      headers: { causationId: randomUUID() },
    });

    expect(result).toEqual({
      outcome: "rejected",
      code: "invalid_causation_id",
    });
  });

  it("lets an automation declare an active delegated Recruiter", async () => {
    const harness = createMemoryAtsHarness();
    const token = `token-${randomUUID()}`;
    const recruiter = await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token: `token-${randomUUID()}`,
    });
    await harness.provisionActor({
      type: "automation",
      displayName: "Indexer Bot",
      active: true,
      token,
      allowedOperations: ["listJobs"],
    });

    const result = await buildExecutionContext({
      authenticate: (value) => harness.authenticate(value),
      findActorById: (id) => harness.findActorById(id),
      auditOperationExists: () => Promise.resolve(false),
      bearerToken: token,
      headers: { delegatedRecruiterId: recruiter.id },
    });

    expect(result).toMatchObject({
      outcome: "authenticated",
      context: {
        delegatedRecruiterId: recruiter.id,
      },
    });
    if (result.outcome === "authenticated") {
      expect(result.context.actor.type).toBe("automation");
    }
  });

  it("rejects Delegated-Recruiter-Id when the Actor is a Recruiter", async () => {
    const harness = createMemoryAtsHarness();
    const token = `token-${randomUUID()}`;
    const recruiter = await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token,
    });

    const result = await buildExecutionContext({
      authenticate: (value) => harness.authenticate(value),
      findActorById: (id) => harness.findActorById(id),
      auditOperationExists: () => Promise.resolve(false),
      bearerToken: token,
      headers: {
        delegatedRecruiterId: recruiter.id,
      } satisfies TransportIdentityHeaders,
    });

    expect(result).toEqual({
      outcome: "rejected",
      code: "delegation_not_allowed",
    });
  });

  it("rejects Delegated-Recruiter-Id when the Recruiter is inactive", async () => {
    const harness = createMemoryAtsHarness();
    const token = `token-${randomUUID()}`;
    const inactiveRecruiter = await harness.provisionActor({
      type: "recruiter",
      displayName: "Inactive Recruiter",
      active: false,
      token: `token-${randomUUID()}`,
    });
    await harness.provisionActor({
      type: "automation",
      displayName: "Indexer Bot",
      active: true,
      token,
      allowedOperations: ["listJobs"],
    });

    const result = await buildExecutionContext({
      authenticate: (value) => harness.authenticate(value),
      findActorById: (id) => harness.findActorById(id),
      auditOperationExists: () => Promise.resolve(false),
      bearerToken: token,
      headers: { delegatedRecruiterId: inactiveRecruiter.id },
    });

    expect(result).toEqual({
      outcome: "rejected",
      code: "invalid_delegation",
    });
  });

  it("rejects missing or invalid credentials indistinguishably", async () => {
    const harness = createMemoryAtsHarness();

    const missing = await buildExecutionContext({
      authenticate: (value) => harness.authenticate(value),
      findActorById: (id) => harness.findActorById(id),
      auditOperationExists: () => Promise.resolve(false),
      bearerToken: undefined,
      headers: {},
    });
    const invalid = await buildExecutionContext({
      authenticate: (value) => harness.authenticate(value),
      findActorById: (id) => harness.findActorById(id),
      auditOperationExists: () => Promise.resolve(false),
      bearerToken: `token-${randomUUID()}`,
      headers: {},
    });

    expect(missing).toEqual({ outcome: "unauthenticated" });
    expect(invalid).toEqual({ outcome: "unauthenticated" });
  });
});
