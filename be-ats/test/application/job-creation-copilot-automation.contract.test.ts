import { createHash, randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import { isJobRepresentation } from "../../src/application/ats-application.js";
import { SEED_JOB_CREATION_COPILOT } from "../../src/demo/seed-constants.js";

function fingerprintFor(payload: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");
}

const COPILOT_OPS = [
  "listJobs",
  "getJob",
  "listJobTemplates",
  "getJobTemplate",
  "createJob",
  "createJobFromTemplate",
  "duplicateJob",
  "updateJobBasics",
  "updateJobRoleDetails",
  "updateJobLocationWorkMode",
  "updateJobCompensation",
  "updateJobRequisition",
  "updateJobHiringTeam",
  "updateJobCandidateForm",
  "reconfigureHiringProcess",
  "reconfigureEvaluationRubric",
  "openJob",
  "suggestJobSources",
  "suggestEvaluationRubric",
] as const;

const EXCLUDED_OPS = [
  "closeJob",
  "reopenJob",
  "createCandidate",
  "listCandidates",
  "getCandidate",
  "createApplication",
  "addApplicationNote",
  "getJobApplyProjection",
  "requestCandidateAccess",
] as const;

describe("Job Creation Copilot automation Actor [ATS-DEMO]", () => {
  it("exposes a narrow copiloto allowlist distinct from Catalog and Portal seeds", () => {
    expect([...SEED_JOB_CREATION_COPILOT.allowedOperations].sort()).toEqual(
      [...COPILOT_OPS].sort(),
    );
    for (const op of EXCLUDED_OPS) {
      expect(SEED_JOB_CREATION_COPILOT.allowedOperations).not.toContain(op);
    }
    expect(SEED_JOB_CREATION_COPILOT.displayName).toBe(
      "Job Creation Copilot Automation (synthetic)",
    );
    expect(SEED_JOB_CREATION_COPILOT.token).toBe(
      "seed-token-job-creation-copilot",
    );
  });

  it("allows createJob with Delegated-Recruiter-Id and audits both identities", async () => {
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
    const correlationId = randomUUID();
    const command = { type: "createJob" as const, title: "Copiloto Draft" };

    const result = await harness.application.execute(command, {
      actor: copiloto,
      correlationId,
      delegatedRecruiterId: recruiter.id,
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor(command),
      },
    });

    expect(result.outcome).toBe("succeeded");
    if (result.outcome !== "succeeded") {
      throw new Error("expected succeeded createJob");
    }
    expect(isJobRepresentation(result.value)).toBe(true);

    const audit = await harness.findAuditEntry(result.operationId);
    expect(audit).toEqual({
      operationName: "createJob",
      result: "succeeded",
      actorId: copiloto.id,
      delegatedRecruiterId: recruiter.id,
      correlationId,
      causationId: null,
      resourceIds: [result.value.id],
    });
  });

  it("rejects closeJob outside the copiloto allowlist", async () => {
    const harness = createMemoryAtsHarness();
    const recruiter = await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token: `token-${randomUUID()}`,
    });
    const copiloto = await harness.provisionActor({
      type: "automation",
      displayName: SEED_JOB_CREATION_COPILOT.displayName,
      active: true,
      token: `token-${randomUUID()}`,
      allowedOperations: [...SEED_JOB_CREATION_COPILOT.allowedOperations],
    });

    const created = await harness.application.execute(
      { type: "createJob", title: "To Close" },
      {
        actor: recruiter,
        correlationId: randomUUID(),
        idempotency: {
          key: `key-${randomUUID()}`,
          fingerprint: fingerprintFor({ title: "To Close" }),
        },
      },
    );
    if (created.outcome !== "succeeded" || !isJobRepresentation(created.value)) {
      throw new Error("expected recruiter createJob");
    }

    const correlationId = randomUUID();
    const closeCommand = {
      type: "closeJob" as const,
      jobId: created.value.id,
      expectedVersion: created.value.version,
    };
    const result = await harness.application.execute(closeCommand, {
      actor: copiloto,
      correlationId,
      delegatedRecruiterId: recruiter.id,
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor(closeCommand),
      },
    });

    expect(result.outcome).toBe("rejected");
    if (result.outcome !== "rejected" || result.operationId === undefined) {
      throw new Error("expected rejected closeJob with operationId");
    }
    expect(result.code).toBe("operation_not_allowed");

    const audit = await harness.findAuditEntry(result.operationId);
    expect(audit).toMatchObject({
      operationName: "closeJob",
      result: "rejected",
      actorId: copiloto.id,
      delegatedRecruiterId: recruiter.id,
      correlationId,
    });
  });
});
